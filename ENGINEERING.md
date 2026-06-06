# Backend Engineering Standards

**design-api**

Status: Draft v0.1 for review
Scope: Backend only. Frontend standards live in `design-web`.
Strictness: Enforced. Where a rule can be checked by a machine, it is, and CI fails when it's broken. Where it can't, review enforces it.

This document is the contract for how we build the backend. It's opinionated on purpose. The product exists to teach disciplined design — deep modules, narrow interfaces, decisions grounded in real tradeoffs — and the codebase has to practice what the product preaches. A contributor should be able to read this once and know what "good" looks like here.

Every rule has a rationale. If a rule's rationale no longer holds, we change the rule in a PR against this document, with the reasoning. Standards are versioned like code.

---

## 1. Philosophy

Three principles sit above every specific rule. When a specific rule is silent, these decide.

**Deep modules, narrow interfaces.** Following Ousterhout. A module should hide a lot of complexity behind a small interface. The cost of a module is its interface, not its implementation, so we push complexity down into implementations and keep interfaces small. This is the single most important principle in the codebase and the one the product itself is built to teach.

**Depth beats brevity. A deep module is allowed to be large.** This principle resolves a tension that runs through this document. Several rules cap size — function length, complexity, file length. Those exist to catch *tangled* implementations, where multiple responsibilities hide in one place. They must never be read as pressure to split a genuinely deep module into shallow ones. A 700-line file that is one deep module behind a five-method interface is healthier than three 250-line files with new interfaces stitched between them, because every new interface is a new cost. When a size rule and module depth conflict, depth wins, and the size rule yields to a human judgment call. The thing we keep small is the interface, never the hidden implementation.

**Boundaries are typed and validated.** Anything crossing a module boundary — HTTP request, agent call, database row, external API response — is a validated Pydantic model, never a loose dict. The boundary is where bugs are cheapest to catch and most expensive to miss.

**The agent is the product, so the agent is tested like the product.** The agent layer gets eval-driven development, not vibes. Behavior is specified, measured, and regression-tested. A prompt change is a code change and goes through the same gates.

---

## 2. Project structure

Domain-driven, not technical-layer-driven. We group by business capability, because flat and technical-layer structures fail as complexity grows — a pattern confirmed across production FastAPI guidance and the canonical fastapi-best-practices conventions. Within each domain, three layers each form a deep module with a narrow interface to the one above: the router (HTTP), the service (business logic), and the repository (the only code that touches the database).

```
app/
  main.py              FastAPI app + lifespan. Wires routers. No logic.
  config.py            Global settings via Pydantic BaseSettings.
  database.py          Async engine + session factory.
  models.py            Shared Pydantic / SQLAlchemy bases only.
  exceptions.py        Global exception types + handlers.
  interfaces.py        Formal contracts (Protocol/ABC) for substitution points only.

  agent/               THE AGENT DOMAIN. The only place that imports ADK.
    runner.py          Narrow interface: canvas state in -> edits + message out.
    prompts/           System prompts. Plain strings. Versioned.
    tools/             Canvas-manipulation tools the agent can call.
    adapters/          Model provider implementations behind one Protocol.
    schemas.py         Pydantic models for agent I/O.
    evals/             Eval cases (JSON/YAML) + pytest runners.
    service.py         Orchestration logic.
    exceptions.py      Agent-specific errors.

  canvas/              Canvas state: graph model, operations, serialization.
    router.py  schemas.py  models.py  service.py  repository.py  dependencies.py  exceptions.py

  designs/             Persistence: save, load, fork, export.
    router.py  schemas.py  models.py  service.py  repository.py  dependencies.py  exceptions.py

  patterns/            Pattern library loading + lookup.
    router.py  schemas.py  service.py  repository.py  exceptions.py

tests/
```

The three layers, and why each is a deep module:

- **Router** hides HTTP. Validates input, calls the service, shapes the response. No business logic. Its interface is the route signatures.
- **Service** hides business logic. Orchestrates the domain's behavior, calls the repository for data. Never writes a query, never sees HTTP. Its interface is its public functions, which are what other domains import.
- **Repository** hides the database. Translates between domain objects and storage — sessions, queries, transactions, ORM-to-object mapping all live here and nowhere else. Its interface is domain-shaped (`get_design_by_id`, `save_design`), so the service never knows or cares that the store is Postgres. This is what makes storage swappable and the service testable without a real database.

Rules, enforced in review (and by import-linter where noted):

- **One domain per directory.** A domain has a single responsibility. If you can't name it in one phrase, it's two domains.
- **Cross-domain imports use the explicit module path** (`from app.canvas import service as canvas_service`), never reaching into another domain's internals. Domains talk through their service interface. Enforced by import-linter.
- **The database is touched only in `repository.py`.** Services call repositories; routers never see the database. A query outside a repository is a review rejection. This keeps the data layer a deep module and the swap point clean.
- **`api`/router files are thin.** Validate input, call the domain service, shape the response. No business logic in routers.
- **ADK is imported only inside `app/agent/`.** This is the hardest line in the codebase. If you're importing ADK elsewhere, route through `agent/runner.py` instead. Enforced by import-linter as a forbidden-import contract on the external `google` package outside `app/agent/`, because import-linter checks external packages at top-level granularity.

### Formal interfaces: only at substitution points

Python expresses a module's interface through its public functions and type signatures. We do **not** split modules into separate interface and implementation files by default — in Python that adds a file and an indirection without hiding any more complexity, and it works against module depth. The public surface of a module *is* its interface.

We define a formal interface (a `Protocol` or ABC, living in `interfaces.py` or the domain's `adapters/`) in exactly one situation: when there are **multiple implementations behind one contract** or a **hard substitution boundary**. Concretely:

- **The model adapter** — Claude, Gemini, local models behind one `Protocol`. This is the canonical case: the whole point is substitutability, so the contract must be explicit.
- **The storage layer**, if and when we support a backend other than Postgres. Until then, the repository's public functions are a sufficient interface on their own.

A domain service with exactly one implementation does **not** get a Protocol. Adding one for a single implementation is ceremony that hides nothing and adds an interface cost for no substitution benefit. Reach for the formal interface when something genuinely varies behind it, never by default.

## 3. Typing and validation

**mypy strict mode, enforced in CI.** `disallow_untyped_defs`, `warn_return_any`, `disallow_any_generics`, the full strict set. Untyped code fails the build. AI libraries without type stubs get `ignore_missing_imports` per-module overrides — never a blanket ignore.

**Every boundary is a Pydantic v2 model.** Request bodies, response models, agent inputs and outputs, LLM structured outputs, external API responses. No `dict[str, Any]` crossing a boundary. The one allowed exception is genuinely unstructured passthrough data, which must be named and commented as such.

**Pydantic models are strict.** Use `model_config = ConfigDict(strict=True, extra="forbid")` on boundary models. Unexpected fields are errors, not silently dropped. We want to know when the shape we expect and the shape we get diverge.

**Validation that needs I/O lives in FastAPI dependencies, not Pydantic validators.** Pydantic validators must stay pure and synchronous — checking a value against the database belongs in a dependency, which can be async and chained. This matches the canonical convention and avoids the async-validator trap.

**API schemas and database models are separate types.** This is the standard separation in mature FastAPI codebases and we adopt it deliberately. The public API contract (request and response shapes) lives in `schemas.py` as Pydantic models. The persistence representation (the SQLAlchemy ORM model) lives in `models.py`. They are not the same object, and the repository layer translates between them. The payoff: a database column rename, a denormalization, or an index change never ripples out to break the API contract the frontend depends on, and a field we store internally (a soft-delete flag, an internal cost counter) never leaks into a response just because it exists on the row. The cost is the translation step in the repository and a little duplication between the two model sets early on.

We bound that cost so the separation stays worth it rather than becoming ceremony: when an API schema and a DB model are genuinely identical and there is no reason they would ever diverge — a small lookup table, say — a single model is acceptable, marked with a comment noting the deliberate choice. The default is separation; the exception is small, stable, and documented. The translation lives only in the repository, never in the router or service.

## 4. Domain state and derived data

Boundaries are typed (section 1). This section governs how state evolves, and how derived values stay consistent once more than one thing can write them.

- **One canonical representation per fact.** A piece of domain state lives in exactly one authoritative field or type. Denormalized or derived copies are computed from it, never edited in parallel. Two fields holding "the same" fact diverge under concurrency, and reconciling them after the fact costs far more than never splitting them.
- **Lifecycle status is an explicit state machine.** Define the states, their ordering, and the terminal states in one place, and route every transition through a single guarded function — not assignments scattered across the codebase. Transitions are forward-only unless a backward transition is explicitly defined, and terminal states (delivered, cancelled, archived) are never silently overwritten.
- **State updates are idempotent and order-independent.** Any path that can run more than once — a webhook, a scheduler, a retry, a re-submission — must produce the same result and must not regress state on a duplicate or late event. This is what makes at-least-once processing safe, which is the only delivery guarantee most real systems offer.
- **Derived read models are computed once and read everywhere.** When a value is resolved from several inputs (a priority order, a merge), compute it in one place and persist the projection, so every surface reads the same answer. Computing it on the fly in one endpoint while another reads raw state is how a single entity ends up showing three different statuses. The API-schema/DB-model split in section 3 is this same instinct applied to shape; this applies it to derived values.

Rationale: most "the data is inconsistent" bugs are really "the same fact had two homes," or "a projection was computed in one path and not another." Modeling state as one canonical, monotonic, idempotently-updated thing removes the class rather than patching instances.

## 5. Async discipline

FastAPI is async-first, and misusing it silently destroys throughput. These rules are not optional.

- **Never make a blocking call inside an `async def` route or dependency.** A blocking call freezes the entire event loop and every concurrent request with it. This is the most damaging single mistake possible in this codebase.
- **If a route does only blocking I/O with no `await`, define it as `def`, not `async def`.** FastAPI runs sync routes in a threadpool where blocking is safe. Choose deliberately, never `async` "just because."
- **To call a sync library from an async context, wrap it** in `run_in_threadpool`. Don't call it directly.
- **All database and external-API calls are async.** The LLM client, the HTTP client, the DB driver — all async, all awaited.

Rationale matters here because the cost is invisible until load: the default Starlette threadpool is small, and saturating it slows every sync route in the app.

## 6. Resilience and external dependencies

Async discipline (section 5) keeps the event loop healthy. This section keeps the app healthy when something it depends on is slow, flaky, or down. We wrap an LLM and call third-party services, so a dependency failing is a normal operating condition, not an exception.

- **Every outbound call has an explicit timeout.** Model calls, HTTP clients, the database, any scraper. An unbounded wait turns one slow dependency into a stalled worker and, under load, a stalled service. A call without a timeout is a review rejection.
- **Never block a user-facing request on slow or unreliable work.** Tier work by cost and reliability. Fast and reliable (a sub-second lookup) may run in-band. Slow or flaky — a multi-second scrape, a headless browser, a captcha solve, a long agent loop — runs as a background job, and the request returns an explicit "pending" state the client resolves later. "Slow but correct" in the request path is a false economy: it couples latency to the dependency's worst case and still fails when the dependency does.
- **Retries are bounded, backed off, and idempotent.** Retry only transient failures, with a capped attempt count and jittered backoff. Never blind-retry a non-idempotent action. On exhaustion, surface a clean terminal error rather than looping and burning cost. This generalizes the agent's "retry once on structured-output failure, then surface" rule in section 7.
- **Isolate failure domains.** A slow dependency must not exhaust a pool that healthy requests share — the threadpool note in section 5 is one instance. Give expensive or unreliable work its own bounded concurrency.
- **Background and scheduled jobs are idempotent, bounded, and observable.** A scheduled job processes a bounded batch, is safe to run twice, logs what it processed and skipped, and never silently caps coverage. If it drops work (top-N, a rate limit), it says so.
- **Degrade honestly.** When a value cannot be obtained, represent "unknown" explicitly in the model and the response. We never fabricate a plausible value to fill a field. A truthful "not available yet" is correct; an invented value is a bug that looks like a feature.

Rationale: these are the standard stability patterns — timeouts, fail-fast, bulkheads, bounded retries. Their cost is invisible until a dependency degrades, at which point its absence takes the whole service down with it.

## 7. The agent layer

This is where we differ most from a normal backend, and where the strictest discipline applies.

**Prompts are versioned plain strings in `app/agent/prompts/`.** No template DSL. We iterate on prompts daily; a DSL adds friction with no payoff at our scale. Each prompt file has a version identifier in its name or header. Changing a prompt is a code change, reviewed like any other.

**Tools follow Anthropic's tool-design guidance.** Build a few high-impact tools that map to workflows the agent actually needs, not a thin wrapper around every internal function. Group related tools with a consistent naming scheme (`canvas_add_module`, `canvas_set_interface`, `canvas_connect`). Return what matters in human-readable form, not raw IDs. A well-named, well-described tool measurably improves agent reliability, so tool descriptions are treated as production code and reviewed carefully.

**Structured output is mandatory for anything the system consumes.** The agent's proposed canvas edits come back as validated Pydantic models via the provider's structured-output mode. Free text is only for the chat message shown to the user. On a validation failure, retry once with the error in context, then surface a clean error — never silently retry forever and burn tokens.

**Model access goes through one adapter.** LiteLLM under ADK. No domain calls a provider SDK directly. Default to Claude; support BYOK and local models for self-hosters. Model name and provider come from config, never hardcoded.

**Context is a finite resource, managed deliberately.** Following Anthropic's context-engineering guidance, we don't dump the entire canvas and conversation into every call. We pass the relevant slice. What's relevant is a deliberate decision in `runner.py`, documented, not accidental.

## 8. Eval-driven development for the agent

This is a hard gate, not a nicety. Static unit tests cannot catch agent regressions because the same input can produce different outputs, and a small prompt change can break tool-calling in subtle ways.

- **Every agent behavior has an eval case.** Eval cases live in `app/agent/evals/` as JSON or YAML, version-controlled alongside the code. We use ADK's evaluators: `ResponseEvaluator` for output quality and `TrajectoryEvaluator` for whether the agent called the right tools in the right order. Trajectory matters as much as final output — an agent that reaches a fine answer the wrong way is a latent bug.
- **Any PR that touches a prompt, a tool, or the agent loop must show the eval suite passing.** This is checked in review and, once the suite is stable, gated in CI.
- **New agent behavior ships with its eval case in the same PR.** Behavior without an eval is behavior we will silently break later.
- **We evaluate across at least output quality, and tool-call trajectory.** Cost and latency are tracked as the suite matures. Production agent evaluation in the field averages around three evaluation types per task — we start with two and grow.
- **Five canonical scenarios are the baseline suite from day one:** URL shortener, real-time chat, payment ledger, AI agent platform, vessel tracking. Every agent change runs against all five.

## 9. Error handling

**Result objects for expected failures, exceptions for the unexpected.** A malformed model output, a missing pattern, a timed-out session, a not-found design — these are things a user can legitimately hit, and they return structured error objects the API layer renders cleanly. Reserve raised exceptions for "this should never happen" invariants.

**Each domain owns its exception types** in `domain/exceptions.py`, subclassing a shared base. No raising bare `Exception` or `HTTPException` from inside a service — services raise domain exceptions, and the API layer translates them to HTTP responses via registered handlers.

**Error responses have one shape across the whole API.** A consistent JSON error envelope (code, message, optional detail). The frontend depends on this contract; it doesn't change without a version bump.

**Never leak internals in error messages.** Stack traces, model prompts, and design content never appear in a client-facing error. They go to structured logs, not the response.

## 10. API design

- **Versioned from the first commit.** All routes under `/api/v1/`. Versioning is cheap now and saves a breaking-change crisis later.
- **RESTful resource naming.** Plural nouns (`/api/v1/designs`, `/api/v1/patterns`). Verbs live in HTTP methods, not paths. The one allowed exception is genuinely action-shaped endpoints (`/api/v1/designs/{id}/fork`), used sparingly.
- **Correct status codes.** 200/201/204 for success by semantics, 400 for client validation, 401/403 for auth, 404 for missing, 409 for conflict, 422 for semantic validation, 5xx only for genuine server faults.
- **Every endpoint declares a `response_model`.** Responses are validated on the way out, not just trusted.
- **List endpoints paginate from day one.** No unbounded list responses. Cursor-based pagination preferred for anything that grows.
- **Field types are honest and stable.** A response field is its declared scalar type or null, never sometimes-a-scalar-and-sometimes-an-object. Don't ship a structured object in a field a client renders as a scalar, and don't design clients to fall back across shapes. Strict `response_model`s enforce most of this; the rule is the intent behind them.
- **Never fabricate data to fill a response.** Unknown is an explicit null or status field, not a plausible default. A made-up value is indistinguishable from a real one to the client, which is worse than an honest absence.

## 11. Database and schema evolution

The schema outlives any single deploy and is shared with whatever is already running against it. We change it as carefully as a public API.

- **Every schema change is a reviewed, reversible migration, run in CI against a real database.** CI executes the full migration chain on a throwaway instance on every PR, so a migration that fails on a populated or differently-shaped database is caught before deploy, not during it.
- **Expand, migrate, contract (parallel change) for anything a running system or client depends on.** Add the new shape, backfill, keep the old shape working through at least one release, then remove it. A breaking rename or type change in a single step is a rejection.
- **Keep a backward-compatible shim during a transition, and remove it deliberately.** A deprecated field that still returns the new value keeps clients alive across the cutover; it gets a removal date or a tracking issue, not permanent residence.
- **Know the database's migration footguns, and test the shapes that exist in the wild.** PostgreSQL cannot use a newly added enum value in the same transaction that adds it; a long-lived production database can differ from a fresh one in column type or constraints. Verify migrations against both.

Cross-reference: section 3's API-schema/DB-model separation is what keeps a migration from rippling into the client contract.

## 12. File and function size limits

These limits exist to catch *tangled* implementations — multiple responsibilities crammed into one place — not to break deep modules into shallow ones. Read section 1's depth principle alongside this: the thing we keep small is the interface, and a deep module is allowed a large implementation. So the limits split into two kinds.

**Hard gates (fail CI).** These catch tangling and almost never conflict with depth, because the fix is always extraction into private helpers *within the same module*, which adds no interface:

- **Functions: 50 lines maximum.** A longer function is usually several functions wearing a trenchcoat. Break it into private (underscore-prefixed) helpers in the same file — depth preserved, no new interface.
- **Cyclomatic complexity: 10 maximum** per function, via ruff's mccabe (`C90`). Too many branches in one place; extract them.
- **Function arguments: 5 maximum.** More wants a Pydantic model grouping them, which also serves the typed-boundary rule.

**Soft signal (warns, triggers a review question, does not fail CI).**

- **Files: 400 lines is a review trigger, not a hard cap.** When a file crosses it, CI flags it and the reviewer asks one question: *is this one deep module, or two shallow ones hiding in one file?* If it's genuinely one deep module — the canvas graph engine, the agent's context assembly — the file is allowed to be long, and that's the right outcome. If it's two responsibilities tangled together, split it. The number is a prompt for human judgment, never an automatic rejection, because a blunt line cap that forces deep modules apart would contradict the core philosophy.

Carve-outs: test files and generated migration files are exempt from all of these. Where a function genuinely needs to exceed a hard limit, it takes an inline ignore with a justification comment, making the exception visible and reviewable rather than silent.

## 13. Tooling and enforcement

The toolchain is the enforcement mechanism. If it isn't checked by a tool, it isn't a standard, it's a hope. Everything in this section either passes or fails CI; nothing here relies on remembering to do it.

- **uv** for dependency and environment management. One tool, fast, reproducible. Lockfile committed and required to be in sync.
- **ruff** for linting and formatting. Rule set at minimum: `E, W, F, I, B, UP, S, SIM, RUF, C90, D, T20, ASYNC`. What these buy us: `S` is the Bandit security subset, `C90` is complexity, `D` is docstring presence on public APIs, `T20` bans stray `print`, `ASYNC` catches blocking calls in async contexts (directly enforcing section 5). Tests get per-file ignores for assert and docstring rules. The function-length and complexity limits (section 12) are hard failures here; the file-length limit is reported as a non-failing warning that surfaces the file for the reviewer's depth question.
- **mypy** strict mode in CI. Core modules (`app/agent/*`, every `schemas.py`, `app/models.py`) get the maximal settings including `disallow_any_generics`. Untyped code fails the build.
- **import-linter** enforces the architectural boundaries that ruff can't see: no ADK/`google` imports outside `app/agent/`, no cross-domain imports that bypass a domain's service interface, and no direct database imports outside a `repository.py`. Services are still allowed to call repositories; the forbidden edge is importing `app.database` anywhere else. This is the machine version of section 2's hardest rules.
- **bandit** as a full security pass in CI, supplementing ruff's `S` subset.
- **pip-audit** (or `uv`'s audit) scans dependencies for known CVEs on every CI run and fails on a high-severity finding. Supply chain is OWASP risk #3 for LLM apps; we check it automatically.
- **gitleaks** scans both staged changes (pre-commit) and full history (CI) to block committed secrets. A leaked key is a security incident; we stop it at the door.
- **commitlint** (or equivalent) enforces Conventional Commits format on every commit message.
- **coverage gate**: CI fails if coverage on core modules (`app/agent/`, domain `service.py` and `repository.py` files) drops below an agreed threshold. We don't gate the whole repo on a percentage, but the core is non-negotiable.
- **DeepTeam OWASP red-team suite** runs the prompt-injection and sensitive-information-disclosure categories against the agent on a schedule (not every PR — it's slow and costs tokens), wired to the OWASP LLM Top 10 categories. This is how we keep section 16's agent-security rules honest over time rather than assuming they hold.
- **pre-commit hooks** run the fast subset locally: ruff, ruff-format, mypy on staged files, gitleaks, commit-message lint, and the hygiene hooks (merge-conflict, end-of-file, trailing-whitespace, valid yaml/toml/json). A contributor cannot commit code that fails these.

CI is the source of truth. Pre-commit is the fast local mirror of it. They must not drift — the same tool versions are pinned in both, and updating one without the other is itself a reviewable change.

## 14. Testing

Three tiers, distinct purposes:

- **Unit and integration tests** (`tests/`) mock the model. They are fast, free, deterministic, and must be green on every PR. They never make real model calls — mocking the model keeps the loop fast and the cost zero.
- **Eval tests** (`app/agent/evals/`) hit a real model, cost tokens, and are not part of the fast loop. They gate agent-touching PRs (see section 8).
- **Contract tests** verify the API response shapes the frontend depends on. When the shared schema changes, these catch the break.

Coverage: we don't worship a percentage globally, but core domain services and the agent runner interface have an enforced floor (section 13). A PR that drops coverage on a core module fails CI, not just review.

Test discipline: `TestClient` plus pytest for endpoints, dependency overrides to isolate, fixtures scoped close to their domain. Tests mock at the boundary, not three layers deep.

Debugging discipline: reproduce in a parity environment and fix the root cause, not the symptom. Before changing code, confirm *where* the defect is — "the data is wrong" and "the data is right but a stale projection is served" need different fixes. Dev/prod parity (same containers, same migrations) is what makes a reproduction trustworthy.

## 15. Observability

- **Structured logging (JSON), never `print`.** Ruff's `T20` rules flag stray prints. Logs carry request ID, and for agent calls: prompt version, model name, token counts, latency, and trajectory — but never raw design content unless the user has opted into telemetry.
- **OpenTelemetry tracing** via ADK's built-in instrumentation, exported to a configurable sink (console in dev; Langfuse, Arize, or Phoenix in production — all support OTel). Self-hosters keep their telemetry in their own infrastructure.
- **The agent's decision chain is traceable end to end.** When the agent does something surprising, we must be able to see exactly what it saw and which tools it called, or debugging is impossible. This is a hard requirement, not a nice-to-have.
- **Log the data needed for audit and improvement:** prompts, outputs, prompt versions, model, user feedback signals. Privacy-respecting by default; design content is opt-in.
- **Trace a value across its whole pipeline, not only per call.** For a value that is produced, transformed, persisted, and displayed across modules, emit one consistent, greppable event at each stage (a canonical `key=value` log line), so "where did it diverge?" is a grep, not an investigation.
- **Log the negative space.** Log when expected data is absent — an empty result, a skipped item, an identity that failed to resolve. Silent gaps read as success, and the absence is frequently the signal you needed.

## 16. Security

Our backend sits at the intersection of three threat models, and we are subject to all three OWASP frameworks that cover them. We name them explicitly because "be secure" is not a standard; mapping to a published, peer-reviewed checklist is.

### 16.1 Web API surface — OWASP API Security Top 10

We are a REST API, so the classic API risks apply first.

- **Object-level authorization on every resource.** Loading, forking, or editing a design checks that the requesting user owns or has been granted access to it. The most common and most damaging API vulnerability is letting user A read user B's object by guessing an ID. Every design, every canvas, every saved artifact is authorization-checked at the service layer, not just the route.
- **Function-level authorization.** Admin and privileged operations check role, not just authentication. Being logged in is not being allowed.
- **Unrestricted resource consumption is a first-class concern for us** because every LLM call costs money. Rate limiting on all model-backed endpoints, per-user and global, backed by Valkey. A single user cannot run up unbounded cost, and the system as a whole has a ceiling.
- **No mass assignment.** Pydantic models with `extra="forbid"` mean a client cannot set fields it shouldn't by stuffing extra keys into a request body. The typed-boundary rule doubles as a mass-assignment defense.
- **Parameterized queries only.** No string-built SQL, ever. The ORM handles this; any raw SQL requires review and bound parameters.

### 16.2 LLM surface — OWASP LLM Top 10 (2025)

We wrap an LLM, so these apply directly. The mechanism behind the top risk matters: an LLM processes instructions and data in the same channel, so an attacker can craft input the model reads as a new instruction rather than as content to process. Our agent ingests untrusted input — canvas text the user types, and later GitHub issue threads — so this is not theoretical.

- **Prompt injection (LLM01) is treated as a present threat, not an edge case.** Untrusted content (canvas labels, descriptions, imported issue text) is clearly delimited and marked as untrusted in the prompt, never concatenated raw into instructions. We separate the instruction channel from the data channel as much as the model allows. We assume injection will be attempted and design so the worst case is a bad suggestion, never an unauthorized action.
- **Sensitive information disclosure (LLM02).** The agent's outputs are scanned so that system prompts, other tenants' data, and internal identifiers never leak into a response. System prompt content is never echoed back to the user. This pairs with the API-layer rule that internals never appear in error messages.
- **Insecure output handling.** We treat LLM output as untrusted data and apply the same validation we apply to any external input. The agent's proposed canvas edits are validated Pydantic models, never executed or trusted blindly. The model cannot produce an action; it can only propose a structured edit that our validated code applies.
- **System prompt leakage (LLM07, new in 2025).** We assume the system prompt is not secret and never put anything in it that would be harmful if extracted — no credentials, no secret business logic, no other-user data. Real incidents drove this onto the list; we design as if leakage will happen.
- **Unbounded consumption.** Covered by the rate limiting and per-request token ceilings in 16.1, plus a hard cap on agent loop iterations so a single request cannot spiral.

### 16.3 Agent surface — OWASP Top 10 for Agentic Applications (2026)

This is the newest framework and the most relevant, because an agent that proposes actions has a fundamentally larger attack surface than a model that only answers. The organizing principle, which we adopt by name:

- **Least agency.** Grant the agent the minimum autonomy required for safe, bounded tasks, and no more. This is the agentic equivalent of least privilege, and it is the governing rule for everything the agent can do.
- **Bounded tool blast radius.** Agent tools can modify canvas state and nothing else. A tool that touches the filesystem, the network, executes code, or reaches another service requires explicit review, a documented justification, and ideally a human-in-the-loop confirmation step. This was already our instinct; it is also OWASP's named mitigation for Tool Misuse.
- **Tool misuse and behavior hijacking.** Because untrusted input can try to redirect the agent (see prompt injection above), every tool call the agent makes is validated against what the user is actually authorized to do. The agent acting on a user's behalf cannot exceed that user's own permissions — agent identity is the user's identity, never elevated.
- **Identity and privilege abuse.** The agent never holds credentials broader than the session it runs in. It cannot act across tenants. When we add GitHub integration, the agent's access is scoped per-design and per-user, never a broad token.
- **Bounded autonomy.** A hard limit on reasoning/tool-call iterations per request. An agent cannot loop indefinitely, and a cost ceiling halts a runaway before it becomes an incident.
- **When multi-agent arrives (the critic sub-agent), inter-agent trust is not assumed.** Documented real-world attacks show one compromised agent manipulating another across a session. Sub-agents validate each other's outputs rather than trusting them by default.

### 16.4 Baseline hygiene (applies across all three)

- **Secrets only from environment, never in code or git.** Enforced by gitleaks on staged changes and full history. `.env` is gitignored; `.env.example` documents keys with no values.
- **Input validation at every boundary** via Pydantic, which closes the most common injection vectors by construction.
- **Dependencies scanned and pinned.** pip-audit in CI, lockfile committed, updates are deliberate reviewed PRs. Supply chain is a top-three risk in both the API and LLM frameworks.
- **Red-teaming is automated.** The DeepTeam OWASP suite (section 13) periodically attacks the agent with the LLM Top 10 categories so our 16.2 and 16.3 claims are tested, not assumed.

## 17. Git and PR discipline

- **Conventional Commits, enforced** by a commit-message hook. `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`. This keeps history readable and lets us automate changelogs and versioning later.
- **Branch from `main`**, named `feat/...` or `fix/...`. `main` is protected: no direct pushes.
- **PRs are focused.** One concern each. A PR that fixes a bug and refactors three things is rejected and split.
- **Every PR passes the full CI gate** — ruff (including complexity, docstrings, async, size), mypy strict, import-linter, bandit, pip-audit, gitleaks, commit lint, `tests/`, and the coverage floor on core modules. Agent-touching PRs additionally show evals green.
- **Every non-trivial PR is linked to an issue** agreed in advance. We discuss approach before code for anything beyond a small fix.
- **At least one review approval to merge.** Even for the two of us early on — the second pair of eyes is the point, and it sets the norm before contributors arrive.
- **Non-trivial design decisions get a short Architecture Decision Record (ADR).** The issue and PR record *what* changed; the ADR records *why this option and not the alternatives*, with the tradeoffs, so the reasoning survives the people who made it. ADRs live in `docs/adr/`, are numbered and immutable once accepted, and a superseding decision is a new ADR that references the old one.

## 18. How this document changes

This is a living document, versioned in the repo. To change a standard: open a PR against this file, state the rule you're changing and why its rationale no longer holds, and get review. We'd rather change a rule deliberately than let the codebase quietly drift away from a rule everyone has stopped following. Drift is the enemy; explicit change is healthy.

---

## Appendix: sources

The conventions here are drawn from, and adapted to our specific product, the following:

- Ousterhout, *A Philosophy of Software Design* — deep modules, narrow interfaces, complexity as the enemy.
- zhanymkanov/fastapi-best-practices — domain-driven structure, async route discipline, dependency-based validation, the explicit-import convention.
- Production FastAPI structure guidance (Auth0 engineering blog, multiple 2026 production guides) — layered service/repository separation, versioning.
- Anthropic Engineering: "Building Effective Agents," "Writing Tools for AI Agents," "Effective Context Engineering for AI Agents" — tool design heuristics, structured output, context as finite resource, eval-first development.
- Google ADK documentation — agent/tool/session structure, `ResponseEvaluator` and `TrajectoryEvaluator`, deployment-agnostic packaging.
- Eval-driven development guidance (DeepEval, Langfuse, Confident AI, 2026 LLMOps surveys) — regression detection before deploy, trajectory evaluation, prompts treated like code.
- Modern Python tooling guidance (uv, ruff, mypy strict, 2026 production AI Python configs) — the enforcement toolchain and strict-mode configuration.
- Pre-commit and security guidance (ruff S-rules, bandit, gitleaks, pip-audit) — layered secret detection and security scanning.
- OWASP API Security Top 10 — object-level and function-level authorization, unrestricted resource consumption, mass assignment.
- OWASP Top 10 for LLM Applications (2025) — prompt injection, sensitive information disclosure, insecure output handling, system prompt leakage, unbounded consumption.
- OWASP Top 10 for Agentic Applications (2026) — least agency, bounded tool blast radius, tool misuse, identity and privilege abuse, inter-agent trust.
- DeepTeam (Confident AI) — automated OWASP LLM red-teaming wired into the eval pipeline.
- Michael Nygard, *Release It!* — stability patterns: timeouts, circuit breaker, bulkhead, fail fast.
- AWS Builders' Library, "Timeouts, retries, and backoff with jitter" — bounded, jittered retry discipline.
- Scott Ambler & Pramod Sadalage, *Refactoring Databases*; Martin Fowler, "Evolutionary Database Design" and "ParallelChange" — expand/contract schema migration.
- Martin Fowler, "CQRS" and "Reporting Database"; Martin Kleppmann, *Designing Data-Intensive Applications* — derived read models, idempotency, ordering, at-least-once processing.
- Michael Nygard, "Documenting Architecture Decisions"; adr.github.io — lightweight architecture decision records.
- Stripe, "Canonical log lines"; The Twelve-Factor App — pipeline-oriented structured logging, dev/prod parity, logs as event streams.

# DECISIONS.md

A running log of engineering decisions: what we settled, why, and what is still
open. Claude Code and human contributors consult this before assuming a default.
An open decision must not be silently resolved by picking a default — ask first.

Format: each decision has a status (SETTLED / OPEN), the decision or the
question, and a short rationale. Settle an open item by editing it here in a
reviewed change.

---

## Settled

**SETTLED — Canvas substrate: React Flow (xyflow), not tldraw.**
tldraw 4.x moved to a paid commercial license (~$6k/year per team), unacceptable
for an Apache-2.0 product whose self-hosters use it commercially. React Flow is
MIT, free for commercial use, with a custom-node model that matches our module
data model exactly. (Frontend repo, noted here for cross-context.)

**SETTLED — Backend language: Python + FastAPI.**
The bottleneck is LLM latency, not request throughput, so Go's concurrency edge
does not pay off here. Python's LLM ecosystem is years ahead, and both founders
work in Python. Reconsider Go only for specific high-concurrency services later
(e.g. a multiplayer sync server), never for the agent layer.

**SETTLED — Agent framework: Google ADK, scoped to app/agent/ only.**
Apache 2.0, deployment-agnostic, model-agnostic via LiteLLM, with built-in
evals (ResponseEvaluator + TrajectoryEvaluator), sessions, and OTel tracing —
all things we would otherwise build. ADK is contained to the agent domain;
everything else routes through the runner interface.

**SETTLED — Model access: model-agnostic via one adapter, Claude as default.**
LiteLLM under ADK. BYOK everywhere. Self-hosters can point at local models
(Ollama, vLLM). Model name and provider come from config, never hardcoded.

**SETTLED — API schema vs ORM model: separate types.**
Mature-FastAPI default. schemas.py for the API contract, models.py for
persistence, repository translates. Protects the API contract from database
changes and prevents internal fields leaking into responses. Identical,
stable cases (small lookup tables) may use one model with a documented comment.

**SETTLED — Repository pattern: yes, one per domain.**
Three layers per domain (router → service → repository). The repository is the
only code touching the database. Enforced by import-linter.

**SETTLED — Local cache/rate-limit store: Valkey, not Redis CE.**
Valkey is Redis-protocol compatible, Linux Foundation governed, and keeps the
BSD/open-source fit for an Apache-2.0, self-hostable product. Redis 8 is current
but has a less comfortable license story for this project. Client URLs still use
the `redis://` scheme because that is the protocol and library convention.

**SETTLED — Formal interface files: only at substitution points.**
Protocol/ABC for the model adapter and (later) storage. Not for
single-implementation services.

**SETTLED — File length: soft signal, not a hard CI failure.**
Function length (50) and complexity (10) are hard gates because their fix is
private helpers within the same module (no new interface). File length (400) is
a review trigger that asks "one deep module or two tangled ones?" — it would
otherwise contradict the depth-beats-brevity principle.

**SETTLED — License: Apache 2.0.**
Permissive plus patent grant. MIT lacks the patent grant; AGPL deters
enterprise adopters and is not needed.

**SETTLED — Security frameworks: all three OWASP lists.**
API Security Top 10, LLM Top 10 (2025), and Agentic Applications Top 10 (2026).
See ENGINEERING.md §13. Least agency is the governing agent principle.

---

## Open — decide before or early in the build

**OPEN — One-review-to-merge with only two people?**
Option A: enforce one approval from day one, setting the norm before
contributors arrive (friction on a two-person sprint). Option B: relax until
the MVP ships, then turn it on. Leaning A per the "standards early" mandate, but
unconfirmed.

**OPEN — Coverage floor percentage on core modules.**
The CI config sets 80 as a placeholder. Tune it: too high early blocks
legitimate work, too low is meaningless. Decide a real starting number and a
plan to raise it as the suite matures.

**OPEN — First language for code-stub export (v1).**
Python (founder strength) or TypeScript (largest senior-engineer audience)?
Leaning Python for v1, TypeScript for v1.5. Confirm before building the export
feature. (Product decision, affects backend export module.)

**OPEN — Eval suite as a hard CI gate vs required-to-run.**
Currently: evals must run and be reviewed on agent-touching PRs, but pass-rate
does not block the build until the suite is stable (nondeterminism causes flaky
reds). Decide the threshold at which pass-rate becomes a hard gate.

**OPEN — Additional standards to add or leave out.**
Candidates deliberately left out of ENGINEERING.md v0.1: a documentation/ADR
standard (fits the product thesis — recording our own design decisions), a
performance budget (max latency per endpoint type), and a dependency-addition
policy (what justifies a new dependency). Decide which, if any, to add.

**OPEN — Background job runner.**
ARQ (Valkey-backed, async-native) vs Celery. Not needed until we have multi-step
async work. Decide when the first background job appears, not before.

**OPEN — Google ADK dependency once Starlette 1.x is supported.**
Latest `google-adk` currently requires `starlette<1`, while Starlette versions
before 1.0.1 are vulnerable to PYSEC-2026-161 / CVE-2026-48710. The app does
not import ADK yet, so the runtime dependency is intentionally omitted until the
current ADK line supports patched Starlette or a reviewed mitigation exists.

**OPEN — Observability sink for production.**
ADK emits OTel; the sink is configurable. Langfuse vs Arize vs Phoenix for the
hosted tier. Self-hosters keep their own. Decide before hosted launch (v4), not
in v1.

# CLAUDE.md

Standing instructions for Claude Code working in this repository. Read this in
full at the start of every session, then read @ENGINEERING.md, which is the
complete and authoritative engineering standard. This file is the summary; that
file is the contract.

## What this repo is

`design-api` is the backend for an opinionated, agentic system design tool. The
product helps senior engineers design systems well: deep modules, narrow
interfaces, decisions grounded in real tradeoffs. The codebase must practice
what the product preaches. Architecture quality here is not optional polish; it
is the point of the product.

Full product context is in @docs/prd.md. Read it once for the "why" behind the
structure; you do not need it loaded for routine work.

## Non-negotiables

You must never violate these. They are enforced by tooling (ruff, mypy,
import-linter, CI) and by review. If a task seems to require breaking one, stop
and raise it rather than working around it.

- **Deep modules, narrow interfaces. Depth beats brevity** (ENGINEERING.md §1).
  A deep module is allowed a large implementation. Never split a deep module
  into shallow ones to satisfy a line count. The thing kept small is the
  interface, never the hidden implementation.
- **Every boundary is a validated Pydantic v2 model** (§3). No `dict[str, Any]`
  crossing an HTTP, agent, or persistence boundary.
- **API schemas are separate from ORM models** (§3). Request/response shapes
  live in `schemas.py`; persistence models live in `models.py`; the repository
  translates between them. Default to separation.
- **ADK is imported only inside `app/agent/`** (§2). Everything else routes
  through `app/agent/runner.py`. Enforced by import-linter.
- **The database is touched only in `repository.py` files** (§2). Services call
  repositories; routers never see the database. Enforced by import-linter.
- **Layers point downward only**: router → service → repository (§2).
- **Never make a blocking call inside an `async def`** (§4). If a route only
  does blocking I/O, define it `def`, not `async def`. Wrap sync libraries in
  `run_in_threadpool`.
- **Every agent behavior ships with an eval case in the same change** (§6).
  Behavior without an eval is behavior we will silently break later.
- **Least agency for the agent** (§13.3). Agent tools modify canvas state and
  nothing else. A tool touching the filesystem, network, or code execution
  requires explicit review and a documented reason — flag it, do not add it
  silently.
- **Treat untrusted input as untrusted** (§13.2). Canvas text and imported
  issue threads can carry prompt-injection attempts. Delimit and mark them;
  never concatenate them raw into instructions.

## Definition of done

A task is not complete until all of the following pass locally. Run them
yourself before declaring done; do not hand back code you have not gated.

```bash
pre-commit run --all-files     # ruff, format, mypy, import-linter, secrets, hygiene
uv run pytest -m "not eval"    # unit + integration, model mocked
uv run lint-imports --config importlinter.ini
```

For any change touching `app/agent/`, also run and report the eval suite:

```bash
uv run pytest -m eval          # calls a real model; costs tokens
```

## How to work here

- **Discuss approach before large changes.** For anything beyond a small fix,
  describe the plan and the affected modules before writing code. Confirm the
  interface before the implementation — that is the design discipline this
  product exists to teach, applied to ourselves.
- **One concern per change.** Do not mix a bug fix with a refactor. Keep diffs
  focused and reviewable.
- **Conventional Commits** (§14): `feat:`, `fix:`, `refactor:`, `docs:`,
  `test:`, `chore:`. Enforced by a commit-msg hook.
- **Formal interfaces only at substitution points** (§2). Use a Protocol/ABC
  only where there are multiple implementations (the model adapter) or a hard
  substitution boundary (storage). A single-implementation service does not get
  a Protocol — that is ceremony that hides nothing.
- **When a standard is genuinely wrong for a case**, do not quietly work around
  it. Raise it. If we agree, we change @ENGINEERING.md in the same spirit as any
  other reviewed change. Drift is the enemy; explicit change is healthy.
- **When a decision is not yet made**, check @DECISIONS.md. If the answer is
  marked open, ask rather than silently picking a default. An AI filling an
  unstated default is exactly the drift the standards exist to prevent.

## Where things live

See ENGINEERING.md §2 for the full structure. In short: each domain
(`canvas`, `designs`, `patterns`) has `router.py` → `service.py` →
`repository.py`, plus `schemas.py`, `models.py`, `exceptions.py`. The `agent`
domain is special: it is the only place ADK lives, and it holds `runner.py`
(the narrow interface), `prompts/`, `tools/`, `adapters/` (model providers
behind one Protocol), and `evals/`.

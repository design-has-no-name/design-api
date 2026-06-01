# design-api

Backend service for an opinionated, agentic system design tool. FastAPI and Pydantic. Handles canvas state, agent orchestration, the pattern library, and design persistence.

> This repo is the backend only. The frontend lives in [`design-web`](https://github.com/your-org/design-web). The shared data contract (canvas state, module interface specs, agent messages) lives in [`design-schema`](https://github.com/your-org/design-schema).

## What this does

This service is the brain of the tool. It does four things:

1. **Canvas state.** Persists designs as a graph of modules (nodes) and connections (edges), each carrying optional interface specifications.
2. **Agent orchestration.** Runs the design agent that reads the current canvas, asks clarifying questions, surfaces tradeoffs, and proposes edits. The intended framework is Google ADK once its current line supports patched Starlette.
3. **Pattern library.** Serves the catalog of named patterns and real-world tradeoffs that ground the agent's suggestions.
4. **Design persistence.** Save, load, fork, and export designs.

The web layer never talks to ADK directly. It calls this service, and the agent lives behind a narrow interface inside it. That separation is deliberate, and it is the same principle the product itself is built to teach: deep modules, narrow interfaces.

## Stack

- **FastAPI** for the web layer
- **Pydantic v2** for every structure that crosses a boundary
- **Google ADK** for the agent layer once its current line supports patched Starlette
- **LiteLLM** for model abstraction, so any provider works
- **Postgres 18** for persistence (JSONB for design graphs, pgvector later for pattern search)
- **Valkey 9** for Redis-compatible caching and rate limiting

Claude is the default model. Bring your own key for anything. Self-hosters can point at a local model via Ollama or vLLM.

## Quick start

You need Docker Desktop or a compatible Docker Engine. For local non-container
checks, install Python 3.12+ and `uv`.

```bash
git clone https://github.com/your-org/design-api.git
cd design-api

# Copy the example env. Model keys are only needed once agent calls exist.
cp .env.example .env

# Start API, product canvas, Postgres, and Valkey.
# This also applies Alembic migrations for the local database.
make up
```

The API is on `http://localhost:8000`, API docs are on
`http://localhost:8000/docs`, and the product canvas is on
`http://localhost:5173`.

Common commands:

```bash
make logs            # follow all service logs
make down            # stop containers
make migrate         # rerun Alembic migrations inside the API container
make verify          # backend lint/tests plus frontend build
```

## Project layout

```
app/
  main.py            FastAPI app + lifespan. Wires routers, no logic.
  config.py          Settings, loaded from env (Pydantic BaseSettings).
  database.py        Async engine + session factory.
  models.py          Shared SQLAlchemy declarative base.
  exceptions.py      Global exception types + handlers.
  interfaces.py      Formal contracts (Protocol/ABC) for substitution points only.
  agent/             The agent domain. ADK lives here and nowhere else.
    runner.py        The narrow interface: canvas state in, proposed edits out
    service.py       Orchestration logic
    schemas.py       Pydantic models for agent I/O
    prompts/         System prompts, versioned, plain strings
    tools/           Canvas-manipulation tools the agent can call
    adapters/        Model providers behind one Protocol
    evals/           Trajectory and response evals, JSON cases + pytest
  canvas/            Canvas state: router, service, repository, schemas, models, ...
  designs/           Persistence: save, load, fork, export
  patterns/          Pattern library loading and lookup
tests/               Unit + integration, mirrors app/ (model mocked)
  frontend/            Product canvas built with React Flow
```

Each domain is three layers — `router.py` → `service.py` → `repository.py` — plus `schemas.py`, `models.py`, `dependencies.py`, and `exceptions.py`. The full structure and its rationale live in [`ENGINEERING.md`](ENGINEERING.md) §2.

The one rule that matters: **routers stay thin and `agent/` is the only place that imports ADK.** If you find yourself importing ADK outside `agent/`, stop and route it through the agent service interface instead.

## Product Canvas

The product canvas lives in [`frontend/`](frontend/). It is a React Flow app for
editing live, forkable system designs with modules, interface tabs, contracts,
notes, and review affordances.

```bash
cd frontend
npm ci
npm run dev
```

## Configuration

All config is environment variables, loaded via `app/config.py`. See `.env.example` for the full list. The ones you need to start:

- `ANTHROPIC_API_KEY` (or another provider key) — the model the agent uses
- `MODEL_NAME` — defaults to the current recommended Claude model
- `DATABASE_URL` — Postgres connection string
- `REDIS_URL` — Valkey/Redis-compatible connection string

For self-hosting with a local model, set `MODEL_PROVIDER=ollama` and `MODEL_BASE_URL` to your Ollama endpoint. See the deployment docs for details.

## Running the evals

The agent's behavior is tested, not vibed. Eval cases live in `app/agent/evals/` as JSON. They check both the final response and the sequence of tools the agent called.

```bash
uv run pytest app/agent/evals
```

Run these before any PR that touches a prompt or the agent loop. A prompt change that improves one scenario often regresses another, and the evals are how we catch it. If you are adding agent behavior, add an eval case for it in the same PR.

## Testing

```bash
uv run pytest                    # everything
uv run pytest tests/             # unit and integration, no model calls
uv run pytest app/agent/evals    # agent behavior, makes model calls (costs tokens)
```

Unit and integration tests mock the model and are free and fast. Eval tests hit a real model and cost tokens, so they are not part of the default fast loop.

## Deployment

This service is a single Docker image. It runs anywhere that runs containers — Fly.io, Railway, Cloud Run, a VPS, self-hosted Kubernetes.

For production you need Postgres and Valkey reachable from the container, and a session backend that is not in-memory. See `docs/deployment.md`.

## License

Apache 2.0. See [LICENSE](LICENSE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New contributors: look for issues tagged `good first issue`. The fastest way in is improving a pattern entry, adding an eval case, or fixing a typed boundary — all of which teach you the codebase without needing the whole system in your head.

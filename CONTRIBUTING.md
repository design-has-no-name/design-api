# Contributing to design-api

Thanks for considering a contribution. This is the backend for an open-source, agentic system design tool, and it only gets better with a community around it. This guide gets you from clone to merged PR.

## Before you start

- For anything beyond a small fix, open an issue first or comment on an existing one so we can agree on the approach before you write code. This saves you from building something that takes a different direction in review.
- Look for issues tagged `good first issue` if you are new. Good entry points: improving or adding a pattern entry, adding an eval case for agent behavior, tightening a typed boundary, or improving an error message.
- Be kind. We review code, not people. Disagreement is fine, rudeness is not.

## Setting up

You need Python 3.12+, Docker, and a model API key (Anthropic by default, or any LiteLLM-supported provider).

```bash
git clone https://github.com/your-org/design-api.git
cd design-api
cp .env.example .env          # add your model key
uv sync --group dev
make up                       # API, product canvas, Postgres, Valkey, migrations
```

If `time to first successful local run` is more than a few minutes for you, that is a bug in our setup, not in you. Open an issue and tell us where you got stuck. We care about this number.

## The one architectural rule

Modules are deep, interfaces are narrow. Concretely:

- Router files are thin. They validate input, call into a service module, and shape the response. No business logic.
- `agent/` is the only place that imports Google ADK. Everything else talks to the agent through `agent/runner.py`'s narrow interface: canvas state goes in, proposed edits and a chat message come out. If you are reaching for ADK outside `agent/`, route it through that interface instead.
- Anything that crosses the HTTP boundary or the agent boundary is a Pydantic model. No loose dicts across boundaries.

We hold this line strictly because the product we are building exists to teach exactly this discipline. The codebase should practice what it preaches.

## Working on the agent

This is the heart of the product and the area with the most care required.

- Prompts live in `app/agent/prompts/` as plain, versioned strings. No template DSL. Edit them directly.
- Every change to a prompt or the agent loop must run the eval suite: `uv run pytest app/agent/evals`. A change that helps one scenario often quietly breaks another. The evals exist to catch that.
- If you add agent behavior, add an eval case for it in the same PR. Behavior without an eval is behavior we will accidentally break later.
- Eval runs cost tokens because they call a real model. That is expected. Keep new eval cases focused so the suite stays affordable to run.

## Working on the pattern library

Pattern content lives in [`design-patterns`](https://github.com/your-org/design-patterns), not in this repo. This repo loads and serves it. If you want to add or improve a pattern (the named tradeoffs and real-world examples the agent grounds its suggestions in), contribute there. If you are changing how patterns are loaded or looked up, that is here in `app/patterns/`.

## Code style

- Formatting and linting are handled by `ruff`. Run `uv run ruff format` and `uv run ruff check --fix` before committing, or let the pre-commit hook do it.
- Type hints everywhere. We run `mypy` in CI. Untyped code will fail the check.
- Prefer returning explicit result objects over raising for things a user might legitimately hit (malformed model output, a missing pattern, a timed-out session). Reserve exceptions for genuine "this should never happen" cases.

## Tests

```bash
uv run pytest tests/            # unit + integration, mocked model, fast and free
uv run pytest app/agent/evals   # agent behavior, real model, costs tokens
```

Every PR should keep `tests/` green. PRs touching the agent should also show the eval suite passing. Unit and integration tests must not make real model calls — mock the model so the fast loop stays fast and free.

## Commit and PR conventions

- Branch from `main`. Name branches like `fix/short-description` or `feat/short-description`.
- Write commit messages that say what changed and why. The why matters more than the what.
- Keep PRs focused. One concern per PR. A PR that fixes a bug and refactors three other things is hard to review and slow to merge.
- Fill in the PR template. Link the issue it addresses. Note whether it touches the agent (and if so, paste the eval results).
- CI must pass: ruff, format, mypy, import-linter, security scans, and non-eval tests. Agent PRs additionally need the eval suite green.

## What gets merged quickly

- Clear scope, linked to an agreed issue
- Tests included, CI green
- Follows the architectural rule above
- For agent changes, an eval case included and passing

## What slows a PR down

- No prior issue or discussion for a non-trivial change
- Business logic leaking into router files
- ADK imported outside `agent/`
- Loose dicts across boundaries instead of Pydantic models
- Agent behavior changes with no eval
- Mixing unrelated changes in one PR

## Reporting bugs and proposing features

- **Bugs:** open an issue with steps to reproduce, what you expected, what happened, and your environment. A failing test or a minimal reproduction is the fastest path to a fix.
- **Features:** open an issue describing the problem you are trying to solve before the solution you have in mind. We care more about the problem than any particular implementation, and framing it that way usually leads to a better design.
- **Security issues:** do not open a public issue. See [SECURITY.md](SECURITY.md) for how to report privately.

## License

By contributing, you agree that your contributions are licensed under the Apache 2.0 license that covers this project.

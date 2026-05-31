<!-- .github/pull_request_template.md -->

## What and why

<!-- What does this change do, and why? Link the issue it addresses.
     For anything beyond a small fix, the approach should have been agreed in
     the issue before this PR (ENGINEERING.md §14). -->

Closes #

## Scope check

- [ ] One concern only — this PR does not mix a fix with an unrelated refactor.

## Standards checklist

<!-- These mirror the enforced standards. CI checks most of them; confirm the
     ones that need a human eye. -->

- [ ] Boundaries are validated Pydantic models; no `dict[str, Any]` across a
      boundary (§3).
- [ ] API schemas (`schemas.py`) kept separate from ORM models (`models.py`),
      or a single model is used with a documented justification (§3).
- [ ] Database access is only in `repository.py`; services and routers do not
      touch the database (§2).
- [ ] No ADK import outside `app/agent/` (§2).
- [ ] No blocking calls inside `async def` (§4).
- [ ] Any file over 400 lines is a genuine deep module, not two tangled
      responsibilities (§1, §9). If over, note why below.
- [ ] Conventional Commit message (§14).

## Agent changes

<!-- Fill this in only if the PR touches app/agent/ (prompts, tools, the loop).
     Otherwise write "n/a". -->

- [ ] An eval case is included for any new or changed agent behavior (§6).
- [ ] Eval suite run and passing — paste the result below.

```
<!-- uv run pytest -m eval  output summary -->
```

## Local gate

- [ ] `pre-commit run --all-files` passes.
- [ ] `uv run pytest -m "not eval"` passes.

## Notes for the reviewer

<!-- Anything that needs a human judgment call: a soft-limit override, a new
     dependency, a deviation from a standard that we should discuss. -->

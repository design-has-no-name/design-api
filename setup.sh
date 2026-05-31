#!/usr/bin/env bash
# setup.sh — one-time local setup. Gets a contributor (or Claude Code) from
# clone to a working, gated environment. See ENGINEERING.md §10.
set -euo pipefail

echo "==> Checking for uv"
if ! command -v uv >/dev/null 2>&1; then
  echo "uv not found. Install it: https://docs.astral.sh/uv/getting-started/installation/"
  exit 1
fi

echo "==> Installing dependencies (including dev tooling)"
uv sync --group dev

echo "==> Installing pre-commit hooks (lint, type, secrets, commit-msg)"
uv run pre-commit install
uv run pre-commit install --hook-type commit-msg

echo "==> Creating .env from template if absent"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "    .env created. Edit it and set your model key before running the app."
fi

echo "==> Running the full gate once to confirm a clean baseline"
uv run pre-commit run --all-files || {
  echo "Pre-commit reported issues. On a fresh scaffold this is expected to be"
  echo "auto-fixed; re-run 'uv run pre-commit run --all-files' to confirm clean."
}

echo ""
echo "Done. Next steps:"
echo "  1. Edit .env with your model provider key."
echo "  2. Start the stack:    make up"
echo "  3. Run migrations:     make migrate"
echo "  4. Follow logs:        make logs"

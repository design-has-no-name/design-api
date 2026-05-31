SHELL := /bin/bash

.DEFAULT_GOAL := help

.PHONY: help setup up down restart logs ps api-shell migrate test lint verify frontend-build docker-build clean

help:
	@printf "design-api local commands\n\n"
	@printf "  make setup           Install local Python deps and hooks\n"
	@printf "  make up              Start API, frontend prototype, Postgres, and Redis\n"
	@printf "  make down            Stop the local Docker stack\n"
	@printf "  make restart         Rebuild and restart the local Docker stack\n"
	@printf "  make logs            Follow Docker Compose logs\n"
	@printf "  make ps              Show Docker Compose service status\n"
	@printf "  make migrate         Run Alembic migrations in the API container\n"
	@printf "  make test            Run non-eval backend tests locally\n"
	@printf "  make lint            Run backend lint/type/import checks locally\n"
	@printf "  make frontend-build  Build the disposable frontend prototype\n"
	@printf "  make verify          Run backend and frontend verification\n"

setup:
	./setup.sh

up:
	docker compose up --build

down:
	docker compose down

restart:
	docker compose up --build --force-recreate

logs:
	docker compose logs -f

ps:
	docker compose ps

api-shell:
	docker compose exec api bash

migrate:
	docker compose exec api uv run --no-sync alembic upgrade head

test:
	uv run --group dev pytest -m "not eval" -W error::DeprecationWarning

lint:
	uv run --group dev ruff format --check .
	uv run --group dev ruff check .
	uv run --group dev mypy app
	uv run --group dev lint-imports --config importlinter.ini

frontend-build:
	npm run build --prefix frontend

docker-build:
	docker compose build

verify: lint test frontend-build

clean:
	docker compose down --volumes --remove-orphans

"""Alembic migration environment (async).

Reads ``DATABASE_URL`` from the environment so no connection string or secret
lives in a committed file (ENGINEERING.md §13.4). The driver is asyncpg, so
migrations run through an async engine.

TODO(skeleton): wire ``target_metadata`` to the shared declarative ``Base`` once
``app/models.py`` defines it (e.g. ``from app.models import Base`` then
``target_metadata = Base.metadata``). Until then autogenerate has no models to
diff and ``target_metadata`` stays ``None``.
"""

from __future__ import annotations

import asyncio
import os
from logging.config import fileConfig

from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Inject the URL from the environment rather than alembic.ini.
config.set_main_option("sqlalchemy.url", os.environ.get("DATABASE_URL", ""))

# Placeholder until app.models defines a declarative Base (see module docstring).
target_metadata = None


def run_migrations_offline() -> None:
    """Run migrations without a live DB connection (emits SQL)."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Configure context against a live connection and run migrations."""
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    """Run migrations with a live async DB connection."""
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())

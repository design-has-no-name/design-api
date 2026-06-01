"""Shared pytest fixtures and dependency overrides."""

import asyncio
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import dispose_engine, get_engine
from app.main import create_app
from app.models import Base


@pytest.fixture
def api_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    """Return a TestClient backed by an isolated async SQLite database."""
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{tmp_path / 'test.db'}")
    get_settings.cache_clear()

    asyncio.run(dispose_engine())
    asyncio.run(_create_schema())
    with TestClient(create_app()) as client:
        yield client
    asyncio.run(dispose_engine())
    get_settings.cache_clear()


async def _create_schema() -> None:
    engine = get_engine()
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

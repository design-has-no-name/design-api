"""Global application settings loaded from the environment."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration sourced from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    model_provider: str = "anthropic"
    model_name: str | None = None
    anthropic_api_key: str | None = None
    model_base_url: str | None = None

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/design_api"
    redis_url: str = "redis://localhost:6379/0"

    agent_max_iterations: int = Field(default=12, ge=1)
    agent_request_token_ceiling: int | None = Field(default=None, ge=1)

    rate_limit_per_user_per_minute: int = Field(default=20, ge=1)
    rate_limit_global_per_minute: int = Field(default=600, ge=1)

    telemetry_enabled: bool = False
    otel_exporter_otlp_endpoint: str | None = None

    environment: Literal["development", "production"] = "development"
    log_level: str = "INFO"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

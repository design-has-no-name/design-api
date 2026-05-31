"""FastAPI application factory and lifespan wiring."""

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict

from app.config import get_settings


class HealthResponse(BaseModel):
    """Response model for the health endpoint."""

    model_config = ConfigDict(strict=True, extra="forbid")

    status: str
    service: str
    environment: str


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()
    api = FastAPI(title="design-api")

    @api.get("/api/v1/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        """Report process-level API health."""
        return HealthResponse(
            status="ok",
            service="design-api",
            environment=settings.environment,
        )

    return api


app = create_app()

"""FastAPI application factory and lifespan wiring."""

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict

from app.config import get_settings
from app.designs.router import router as designs_router
from app.exceptions import AppError, app_error_handler, request_validation_error_handler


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
    api.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["*"],
    )
    api.add_exception_handler(AppError, app_error_handler)
    api.add_exception_handler(RequestValidationError, request_validation_error_handler)
    api.include_router(designs_router)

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

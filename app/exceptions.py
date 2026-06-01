"""Global exception base types and FastAPI handlers."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ConfigDict
from starlette.responses import JSONResponse


class ErrorResponse(BaseModel):
    """Stable API error envelope."""

    model_config = ConfigDict(strict=True, extra="forbid")

    code: str
    message: str
    detail: str | None = None


class AppError(Exception):
    """Base class for expected application errors."""

    status_code = 500
    code = "internal_error"
    public_message = "Something went wrong."

    def __init__(self, detail: str | None = None) -> None:
        """Store safe error detail for API responses."""
        super().__init__(detail)
        self.detail = detail


async def app_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    """Render expected application errors as the shared error envelope."""
    if not isinstance(exc, AppError):
        raise exc
    error = ErrorResponse(
        code=exc.code,
        message=exc.public_message,
        detail=exc.detail,
    )
    return JSONResponse(
        status_code=exc.status_code,
        content=error.model_dump(exclude_none=True),
    )


async def request_validation_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    """Render request validation errors as the shared error envelope."""
    if not isinstance(exc, RequestValidationError):
        raise exc
    error = ErrorResponse(
        code="request_validation_failed",
        message="Request validation failed.",
        detail="One or more request fields are invalid.",
    )
    return JSONResponse(
        status_code=422,
        content=error.model_dump(exclude_none=True),
    )

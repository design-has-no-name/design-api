"""Designs-specific exception types."""

from app.exceptions import AppError


class DesignNotFoundError(AppError):
    """Raised when a design id does not exist."""

    status_code = 404
    code = "design_not_found"
    public_message = "Design not found."

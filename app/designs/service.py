"""Designs business logic for save, load, fork, and export workflows."""

from uuid import UUID

from app.designs import repository
from app.designs.exceptions import DesignNotFoundError
from app.designs.schemas import (
    CanvasUpdateRequest,
    DesignCreateRequest,
    DesignListResponse,
    DesignResponse,
)


async def create_design(request: DesignCreateRequest) -> DesignResponse:
    """Create a design from a validated request contract."""
    return await repository.create_design(request)


async def get_design(design_id: UUID) -> DesignResponse:
    """Return a design or raise a domain error."""
    design = await repository.get_design(design_id)
    if design is None:
        raise DesignNotFoundError()
    return design


async def list_designs(limit: int) -> DesignListResponse:
    """Return a bounded list of designs."""
    return DesignListResponse(items=await repository.list_designs(limit))


async def update_canvas(design_id: UUID, request: CanvasUpdateRequest) -> DesignResponse:
    """Replace the canvas graph for an existing design."""
    design = await repository.update_canvas(design_id, request.canvas)
    if design is None:
        raise DesignNotFoundError()
    return design

"""Designs HTTP routes."""

from uuid import UUID

from fastapi import APIRouter, Query, status

from app.designs import service
from app.designs.schemas import (
    CanvasUpdateRequest,
    DesignCreateRequest,
    DesignListResponse,
    DesignResponse,
)

router = APIRouter(prefix="/api/v1/designs", tags=["designs"])


@router.get("", response_model=DesignListResponse)
async def list_designs(limit: int = Query(default=50, ge=1, le=100)) -> DesignListResponse:
    """List recently updated designs."""
    return await service.list_designs(limit)


@router.post("", response_model=DesignResponse, status_code=status.HTTP_201_CREATED)
async def create_design(request: DesignCreateRequest) -> DesignResponse:
    """Create a design."""
    return await service.create_design(request)


@router.get("/{design_id}", response_model=DesignResponse)
async def get_design(design_id: UUID) -> DesignResponse:
    """Fetch a design."""
    return await service.get_design(design_id)


@router.patch("/{design_id}/canvas", response_model=DesignResponse)
async def update_canvas(design_id: UUID, request: CanvasUpdateRequest) -> DesignResponse:
    """Replace a design's canvas graph."""
    return await service.update_canvas(design_id, request)

"""Designs HTTP routes."""

from uuid import UUID

from fastapi import APIRouter, Query, status

from app.designs import service
from app.designs.schemas import (
    CanvasUpdateRequest,
    DesignCreateRequest,
    DesignListResponse,
    DesignResponse,
    MockKitExportResponse,
    OpenApiExportResponse,
    PostmanExportResponse,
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


@router.get("/{design_id}/exports/openapi", response_model=OpenApiExportResponse)
async def export_openapi(design_id: UUID) -> OpenApiExportResponse:
    """Export HTTP interfaces as an OpenAPI document."""
    return await service.export_openapi(design_id)


@router.get("/{design_id}/exports/postman", response_model=PostmanExportResponse)
async def export_postman(design_id: UUID) -> PostmanExportResponse:
    """Export HTTP interfaces as a Postman collection."""
    return await service.export_postman(design_id)


@router.get("/{design_id}/exports/mock-kit", response_model=MockKitExportResponse)
async def export_mock_kit(design_id: UUID) -> MockKitExportResponse:
    """Export provided interfaces as a lightweight mock kit."""
    return await service.export_mock_kit(design_id)

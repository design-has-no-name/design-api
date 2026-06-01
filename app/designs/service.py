"""Designs business logic for save, load, fork, and export workflows."""

from uuid import UUID

from app.designs import repository
from app.designs.exceptions import DesignNotFoundError
from app.designs.exports import build_mock_kit_export, build_openapi_export, build_postman_export
from app.designs.schemas import (
    CanvasUpdateRequest,
    DesignCreateRequest,
    DesignListResponse,
    DesignResponse,
    MockKitExportResponse,
    OpenApiExportResponse,
    PostmanExportResponse,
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


async def export_openapi(design_id: UUID) -> OpenApiExportResponse:
    """Generate an OpenAPI export for a design's HTTP interfaces."""
    design = await get_design(design_id)
    return build_openapi_export(design.title, design.canvas)


async def export_postman(design_id: UUID) -> PostmanExportResponse:
    """Generate a Postman collection for a design's HTTP interfaces."""
    design = await get_design(design_id)
    return build_postman_export(design.title, design.canvas)


async def export_mock_kit(design_id: UUID) -> MockKitExportResponse:
    """Generate a copyable mock kit for provided interfaces."""
    design = await get_design(design_id)
    return build_mock_kit_export(design.canvas)

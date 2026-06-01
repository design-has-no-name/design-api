"""Pydantic request and response models for the designs API boundary."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.canvas.schemas import CanvasGraph, empty_canvas_graph


class DesignCreateRequest(BaseModel):
    """Request body for creating a design."""

    model_config = ConfigDict(strict=True, extra="forbid")

    title: str = Field(min_length=1, max_length=160)
    canvas: CanvasGraph = Field(default_factory=empty_canvas_graph)


class CanvasUpdateRequest(BaseModel):
    """Request body for replacing a design canvas."""

    model_config = ConfigDict(strict=True, extra="forbid")

    canvas: CanvasGraph


class DesignResponse(BaseModel):
    """Response model for a persisted design."""

    model_config = ConfigDict(strict=True, extra="forbid")

    id: UUID
    title: str
    canvas: CanvasGraph
    created_at: datetime
    updated_at: datetime


class DesignListResponse(BaseModel):
    """Response model for a bounded design list."""

    model_config = ConfigDict(strict=True, extra="forbid")

    items: list[DesignResponse]
    next_cursor: str | None = None


class OpenApiInfo(BaseModel):
    """OpenAPI info block for exported HTTP contracts."""

    model_config = ConfigDict(strict=True, extra="forbid")

    title: str
    version: str = "0.1.0"


class OpenApiResponseObject(BaseModel):
    """Minimal OpenAPI response object."""

    model_config = ConfigDict(strict=True, extra="forbid")

    description: str


class OpenApiRequestBody(BaseModel):
    """Minimal OpenAPI request body object."""

    model_config = ConfigDict(strict=True, extra="forbid")

    description: str


class OpenApiOperation(BaseModel):
    """Minimal OpenAPI operation generated from an interface."""

    model_config = ConfigDict(strict=True, extra="forbid")

    summary: str
    request_body: OpenApiRequestBody | None = Field(
        default=None,
        serialization_alias="requestBody",
    )
    responses: dict[str, OpenApiResponseObject]


class OpenApiPathItem(BaseModel):
    """OpenAPI operations grouped by path."""

    model_config = ConfigDict(strict=True, extra="forbid")

    get: OpenApiOperation | None = None
    post: OpenApiOperation | None = None
    put: OpenApiOperation | None = None
    patch: OpenApiOperation | None = None
    delete: OpenApiOperation | None = None


class OpenApiExportResponse(BaseModel):
    """OpenAPI document generated from HTTP interface contracts."""

    model_config = ConfigDict(strict=True, extra="forbid")

    openapi: str = "3.1.0"
    info: OpenApiInfo
    paths: dict[str, OpenApiPathItem]


class PostmanInfo(BaseModel):
    """Postman collection metadata."""

    model_config = ConfigDict(strict=True, extra="forbid")

    name: str
    schema_url: str = Field(serialization_alias="schema")


class PostmanRequest(BaseModel):
    """Postman request generated from an interface."""

    model_config = ConfigDict(strict=True, extra="forbid")

    method: str
    url: str
    description: str


class PostmanItem(BaseModel):
    """Postman collection item."""

    model_config = ConfigDict(strict=True, extra="forbid")

    name: str
    request: PostmanRequest


class PostmanExportResponse(BaseModel):
    """Postman collection generated from HTTP interface contracts."""

    model_config = ConfigDict(strict=True, extra="forbid")

    info: PostmanInfo
    item: list[PostmanItem]


class MockEndpoint(BaseModel):
    """A mockable interface endpoint from the design."""

    model_config = ConfigDict(strict=True, extra="forbid")

    name: str
    method: str
    path: str
    inputs: str
    outputs: str
    errors: str


class MockKitExportResponse(BaseModel):
    """Copyable local mock kit generated from interface contracts."""

    model_config = ConfigDict(strict=True, extra="forbid")

    endpoints: list[MockEndpoint]
    script: str

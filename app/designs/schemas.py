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

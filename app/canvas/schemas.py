"""Pydantic request and response models for the canvas API boundary."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

BoundaryKind = Literal["entry", "exit"]
ModuleKind = Literal["module", "gateway", "service", "store", "external", "client", "note"]
PlugSide = Literal["left", "right", "top", "bottom"]
PlugRole = Literal["provided", "required"]
PlugStatus = Literal["defined", "draft", "missing"]
ReviewStatus = Literal["draft", "questioned", "accepted"]


class BoundaryModel(BaseModel):
    """Strict base model for API boundary contracts."""

    model_config = ConfigDict(strict=True, extra="forbid")


class InterfaceContract(BoundaryModel):
    """The explicit contract carried by a module interface plug."""

    inputs: str = Field(default="", max_length=2_000)
    outputs: str = Field(default="", max_length=2_000)
    errors: str = Field(default="", max_length=2_000)
    invariants: str = Field(default="", max_length=2_000)


class CanvasPosition(BoundaryModel):
    """Canvas coordinates for a node."""

    x: float
    y: float


class InterfacePlug(BoundaryModel):
    """A connectable interface on a module."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)
    side: PlugSide
    role: PlugRole
    status: PlugStatus = "draft"
    offset: float = Field(default=0.5, ge=0, le=1)
    contract: InterfaceContract = Field(default_factory=InterfaceContract)


class ModuleNode(BoundaryModel):
    """A system module shown on the design canvas."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=160)
    responsibility: str = Field(default="", max_length=1_000)
    kind: ModuleKind = "module"
    position: CanvasPosition = Field(default_factory=lambda: CanvasPosition(x=0, y=0))
    status: ReviewStatus = "draft"
    plugs: list[InterfacePlug] = Field(default_factory=list)
    nested_board_id: str | None = Field(default=None, min_length=1, max_length=80)


class BoundaryNode(BoundaryModel):
    """A nested-board boundary port that represents a parent interface."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)
    kind: BoundaryKind
    position: CanvasPosition = Field(default_factory=lambda: CanvasPosition(x=0, y=0))


class Connection(BoundaryModel):
    """A directed connection between two module plugs."""

    id: str = Field(min_length=1, max_length=80)
    source_module_id: str = Field(min_length=1, max_length=80)
    source_plug_id: str = Field(min_length=1, max_length=80)
    target_module_id: str = Field(min_length=1, max_length=80)
    target_plug_id: str = Field(min_length=1, max_length=80)
    label: str = Field(default="", max_length=160)


class CanvasBoard(BoundaryModel):
    """A board within a canvas graph, including nested boards."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=160)
    modules: list[ModuleNode] = Field(default_factory=list)
    boundaries: list[BoundaryNode] = Field(default_factory=list)
    connections: list[Connection] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_local_references(self) -> Self:
        """Ensure board-local ids and connection endpoints are valid."""
        _ensure_unique([module.id for module in self.modules], "module id")
        _ensure_unique([boundary.id for boundary in self.boundaries], "boundary id")
        node_ids = [module.id for module in self.modules]
        node_ids.extend(boundary.id for boundary in self.boundaries)
        _ensure_unique(node_ids, "canvas node id")
        _ensure_unique([connection.id for connection in self.connections], "connection id")
        plug_ids_by_module = _plug_ids_by_module(self.modules, self.boundaries)
        for connection in self.connections:
            _validate_connection_endpoint(
                plug_ids_by_module,
                connection.source_module_id,
                connection.source_plug_id,
                "source",
            )
            _validate_connection_endpoint(
                plug_ids_by_module,
                connection.target_module_id,
                connection.target_plug_id,
                "target",
            )
        return self


class CanvasGraph(BoundaryModel):
    """The persisted graph contract shared by API, frontend, and agent."""

    root_board_id: str = Field(default="root", min_length=1, max_length=80)
    boards: list[CanvasBoard] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_graph_references(self) -> Self:
        """Ensure graph-wide board references are valid."""
        board_ids = [board.id for board in self.boards]
        _ensure_unique(board_ids, "board id")
        if self.root_board_id not in set(board_ids):
            msg = f"root board {self.root_board_id!r} does not exist"
            raise ValueError(msg)
        _validate_nested_boards(self.boards, set(board_ids))
        return self


def empty_canvas_graph() -> CanvasGraph:
    """Return the smallest valid canvas graph."""
    return CanvasGraph(
        root_board_id="root",
        boards=[CanvasBoard(id="root", name="System")],
    )


def _ensure_unique(values: list[str], label: str) -> None:
    duplicates = {value for value in values if values.count(value) > 1}
    if duplicates:
        sorted_duplicates = ", ".join(sorted(duplicates))
        msg = f"duplicate {label}: {sorted_duplicates}"
        raise ValueError(msg)


def _plug_ids_by_module(
    modules: list[ModuleNode],
    boundaries: list[BoundaryNode],
) -> dict[str, set[str]]:
    plug_ids: dict[str, set[str]] = {}
    for module in modules:
        _ensure_unique([plug.id for plug in module.plugs], f"plug id in module {module.id!r}")
        plug_ids[module.id] = {plug.id for plug in module.plugs}
    for boundary in boundaries:
        plug_ids[boundary.id] = {f"{boundary.id}-h"}
    return plug_ids


def _validate_connection_endpoint(
    plug_ids_by_module: dict[str, set[str]],
    module_id: str,
    plug_id: str,
    endpoint_name: str,
) -> None:
    if module_id not in plug_ids_by_module:
        msg = f"{endpoint_name} module {module_id!r} does not exist"
        raise ValueError(msg)
    if plug_id not in plug_ids_by_module[module_id]:
        msg = f"{endpoint_name} plug {plug_id!r} does not exist on module {module_id!r}"
        raise ValueError(msg)


def _validate_nested_boards(boards: list[CanvasBoard], board_ids: set[str]) -> None:
    for board in boards:
        for module in board.modules:
            if module.nested_board_id is not None and module.nested_board_id not in board_ids:
                msg = f"nested board {module.nested_board_id!r} does not exist"
                raise ValueError(msg)

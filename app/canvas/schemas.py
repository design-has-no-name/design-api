"""Pydantic request and response models for the canvas API boundary."""

from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

BoundaryKind = Literal["entry", "exit"]
ModuleKind = Literal[
    "module",
    "gateway",
    "service",
    "store",
    "external",
    "client",
    "note",
    "flow-step",
]
BoardMode = Literal["architecture", "flow"]
PlugSide = Literal["left", "right", "top", "bottom"]
PlugRole = Literal["provided", "required"]
PlugStatus = Literal["defined", "draft", "missing"]
InterfaceKind = Literal["http", "rpc", "event", "data"]
ReviewStatus = Literal["draft", "questioned", "accepted"]
ArtifactKind = Literal["image", "link"]
ArtifactTargetType = Literal[
    "board",
    "module",
    "interface",
    "connection",
    "bounded_context",
    "artifact",
]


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


class CanvasSize(BoundaryModel):
    """Canvas dimensions for a region."""

    width: float = Field(gt=0)
    height: float = Field(gt=0)


class InterfacePlug(BoundaryModel):
    """A connectable interface on a module."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)
    side: PlugSide
    role: PlugRole
    status: PlugStatus = "draft"
    interface_kind: InterfaceKind = "data"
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


class BoundedContext(BoundaryModel):
    """A region that groups related nodes and can open into a nested board."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=160)
    summary: str = Field(default="", max_length=1_000)
    position: CanvasPosition = Field(default_factory=lambda: CanvasPosition(x=0, y=0))
    size: CanvasSize = Field(default_factory=lambda: CanvasSize(width=360, height=220))
    opacity: float = Field(default=0.18, ge=0.05, le=1)
    collapsed: bool = True
    child_ids: list[str] = Field(default_factory=list)
    nested_board_id: str | None = Field(default=None, min_length=1, max_length=80)


class ArtifactNode(BoundaryModel):
    """A design artifact attached to a board element."""

    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=160)
    kind: ArtifactKind
    target_type: ArtifactTargetType
    target_id: str = Field(min_length=1, max_length=160)
    url: str = Field(default="", max_length=4_000)
    description: str = Field(default="", max_length=1_000)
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
    mode: BoardMode = "architecture"
    modules: list[ModuleNode] = Field(default_factory=list)
    boundaries: list[BoundaryNode] = Field(default_factory=list)
    bounded_contexts: list[BoundedContext] = Field(default_factory=list)
    artifacts: list[ArtifactNode] = Field(default_factory=list)
    connections: list[Connection] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_local_references(self) -> Self:
        """Ensure board-local ids and connection endpoints are valid."""
        _ensure_unique([module.id for module in self.modules], "module id")
        _ensure_unique([boundary.id for boundary in self.boundaries], "boundary id")
        _ensure_unique([context.id for context in self.bounded_contexts], "bounded context id")
        _ensure_unique([artifact.id for artifact in self.artifacts], "artifact id")
        node_ids = [module.id for module in self.modules]
        node_ids.extend(boundary.id for boundary in self.boundaries)
        node_ids.extend(context.id for context in self.bounded_contexts)
        node_ids.extend(artifact.id for artifact in self.artifacts)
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
        _validate_contexts_and_artifacts(self)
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
        for context in board.bounded_contexts:
            if context.nested_board_id is not None and context.nested_board_id not in board_ids:
                msg = f"nested board {context.nested_board_id!r} does not exist"
                raise ValueError(msg)


def _validate_contexts_and_artifacts(board: CanvasBoard) -> None:
    module_ids = {module.id for module in board.modules}
    plug_ids = {plug.id for module in board.modules for plug in module.plugs}
    connection_ids = {connection.id for connection in board.connections}
    context_ids = {context.id for context in board.bounded_contexts}
    artifact_ids = {artifact.id for artifact in board.artifacts}
    board_targets = {
        "board": {board.id},
        "module": module_ids,
        "interface": plug_ids,
        "connection": connection_ids,
        "bounded_context": context_ids,
        "artifact": artifact_ids,
    }
    node_ids = module_ids | context_ids
    for context in board.bounded_contexts:
        for child_id in context.child_ids:
            if child_id not in node_ids:
                msg = f"context child {child_id!r} does not exist"
                raise ValueError(msg)
    for artifact in board.artifacts:
        if artifact.target_id not in board_targets[artifact.target_type]:
            msg = f"artifact target {artifact.target_id!r} does not exist"
            raise ValueError(msg)

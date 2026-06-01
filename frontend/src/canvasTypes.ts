import type { Edge, Node } from "@xyflow/react";

export type Side = "left" | "right" | "top" | "bottom";
export type Role = "provided" | "required";
export type Status = "defined" | "draft" | "missing";
export type InterfaceKind = "http" | "rpc" | "event" | "data";
export type BoardMode = "architecture" | "flow";
export type ReviewStatus = "draft" | "questioned" | "accepted";
export type ArtifactKind = "image" | "link";
export type ArtifactTargetType =
  | "board"
  | "module"
  | "interface"
  | "connection"
  | "bounded_context"
  | "artifact";

export type Contract = {
  inputs: string;
  outputs: string;
  errors: string;
  invariants: string;
};

export type Plug = {
  id: string;
  name: string;
  side: Side;
  offset: number;
  role: Role;
  status: Status;
  interfaceKind?: InterfaceKind;
  contract: Contract;
};

export type InterfaceTemplate = {
  id: string;
  label: string;
  description: string;
  name: string;
  role: Role;
  side: Side;
  interfaceKind: InterfaceKind;
  contract: Contract;
};

export type ModuleKind =
  | "module"
  | "gateway"
  | "service"
  | "store"
  | "external"
  | "client"
  | "note"
  | "flow-step";

export type ModuleData = {
  label: string;
  responsibility: string;
  plugs: Plug[];
  kind?: ModuleKind;
};

export type BoundaryData = { name: string; kind: "entry" | "exit" };

export type BoundedContextData = {
  label: string;
  summary: string;
  opacity: number;
  collapsed: boolean;
  childIds: string[];
  nestedBoardId?: string;
};

export type ArtifactData = {
  label: string;
  kind: ArtifactKind;
  targetType: ArtifactTargetType;
  targetId: string;
  url: string;
  description: string;
};

export type Board = { nodes: Node[]; edges: Edge[]; mode?: BoardMode };

export type SavedDesign = {
  id: string;
  name: string;
  boards: Record<string, Board>;
  backendId?: string;
};

export type CanvasPositionDto = { x: number; y: number };
export type CanvasSizeDto = { width: number; height: number };
export type InterfaceContractDto = Contract;
export type InterfacePlugDto = Omit<Plug, "interfaceKind"> & {
  interface_kind: InterfaceKind;
};
export type ModuleNodeDto = {
  id: string;
  name: string;
  responsibility: string;
  kind: ModuleKind;
  position: CanvasPositionDto;
  status: ReviewStatus;
  plugs: InterfacePlugDto[];
  nested_board_id: string | null;
};
export type BoundaryNodeDto = {
  id: string;
  name: string;
  kind: BoundaryData["kind"];
  position: CanvasPositionDto;
};
export type BoundedContextDto = {
  id: string;
  name: string;
  summary: string;
  position: CanvasPositionDto;
  size: CanvasSizeDto;
  opacity: number;
  collapsed: boolean;
  child_ids: string[];
  nested_board_id: string | null;
};
export type ArtifactDto = {
  id: string;
  name: string;
  kind: ArtifactKind;
  target_type: ArtifactTargetType;
  target_id: string;
  url: string;
  description: string;
  position: CanvasPositionDto;
};
export type ConnectionDto = {
  id: string;
  source_module_id: string;
  source_plug_id: string;
  target_module_id: string;
  target_plug_id: string;
  label: string;
};
export type CanvasBoardDto = {
  id: string;
  name: string;
  mode: BoardMode;
  modules: ModuleNodeDto[];
  boundaries: BoundaryNodeDto[];
  bounded_contexts: BoundedContextDto[];
  artifacts: ArtifactDto[];
  connections: ConnectionDto[];
};
export type CanvasGraphDto = {
  root_board_id: string;
  boards: CanvasBoardDto[];
};
export type DesignDto = {
  id: string;
  title: string;
  canvas: CanvasGraphDto;
  created_at: string;
  updated_at: string;
};
export type DesignListDto = {
  items: DesignDto[];
  next_cursor: string | null;
};

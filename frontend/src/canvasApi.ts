import { MarkerType, type Edge, type Node } from "@xyflow/react";

import type {
  ArtifactData,
  Board,
  BoundaryData,
  BoundedContextData,
  CanvasGraphDto,
  DesignDto,
  DesignListDto,
  InterfacePlugDto,
  ModuleData,
  SavedDesign,
} from "./canvasTypes";

const apiBase = `${window.location.protocol}//${window.location.hostname}:8000/api/v1`;

export const makeEdge = (id: string, source: string, sh: string, target: string, th: string): Edge => ({
  id,
  source,
  target,
  sourceHandle: sh,
  targetHandle: th,
  markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: "#8a8a86" },
});

export const moduleData = (node: Node) => node.data as ModuleData;

export const boardIdFromPath = (pathKey: string) => (pathKey === "" ? "root" : pathKey);

const pathKeyFromBoardId = (boardId: string, rootBoardId: string) =>
  boardId === rootBoardId ? "" : boardId;

export const childPathKey = (pathKey: string, nodeId: string) =>
  pathKey ? `${pathKey}/${nodeId}` : nodeId;

export const designExportUrl = (id: string, format: "openapi" | "postman" | "mock-kit") =>
  `${apiBase}/designs/${id}/exports/${format}`;

const plugToDto = (plug: ModuleData["plugs"][number]): InterfacePlugDto => ({
  id: plug.id,
  name: plug.name,
  side: plug.side,
  offset: plug.offset,
  role: plug.role,
  status: plug.status,
  interface_kind: plug.interfaceKind ?? "data",
  contract: plug.contract,
});

const plugFromDto = (plug: InterfacePlugDto): ModuleData["plugs"][number] => ({
  id: plug.id,
  name: plug.name,
  side: plug.side,
  offset: plug.offset,
  role: plug.role,
  status: plug.status,
  interfaceKind: plug.interface_kind,
  contract: plug.contract,
});

export function toCanvasGraph(boards: Record<string, Board>): CanvasGraphDto {
  return {
    root_board_id: "root",
    boards: Object.entries(boards).map(([pathKey, board]) => ({
      id: boardIdFromPath(pathKey),
      name: pathKey === "" ? "System" : pathKey.split("/").at(-1) ?? "Board",
      mode: board.mode ?? "architecture",
      modules: board.nodes
        .filter((node) => node.type === "module")
        .map((node) => {
          const data = moduleData(node);
          const nestedBoardId = boards[childPathKey(pathKey, node.id)]
            ? boardIdFromPath(childPathKey(pathKey, node.id))
            : null;
          return {
            id: node.id,
            name: data.label,
            responsibility: data.responsibility,
            kind: data.kind ?? "module",
            position: node.position,
            status: "draft" as const,
            plugs: data.plugs.map(plugToDto),
            nested_board_id: nestedBoardId,
          };
        }),
      boundaries: board.nodes
        .filter((node) => node.type === "boundary")
        .map((node) => {
          const data = node.data as BoundaryData;
          return {
            id: node.id,
            name: data.name,
            kind: data.kind,
            position: node.position,
          };
        }),
      bounded_contexts: board.nodes
        .filter((node) => node.type === "context")
        .map((node) => {
          const data = node.data as BoundedContextData;
          return {
            id: node.id,
            name: data.label,
            summary: data.summary,
            position: node.position,
            size: {
              width: typeof node.width === "number" ? node.width : 360,
              height: typeof node.height === "number" ? node.height : 220,
            },
            opacity: data.opacity,
            collapsed: data.collapsed,
            child_ids: data.childIds,
            nested_board_id: data.nestedBoardId ?? boardIdFromPath(childPathKey(pathKey, node.id)),
          };
        }),
      artifacts: board.nodes
        .filter((node) => node.type === "artifact")
        .map((node) => {
          const data = node.data as ArtifactData;
          return {
            id: node.id,
            name: data.label,
            kind: data.kind,
            target_type: data.targetType,
            target_id: data.targetId,
            url: data.url,
            description: data.description,
            position: node.position,
          };
        }),
      connections: board.edges.map((connection) => ({
        id: connection.id,
        source_module_id: connection.source,
        source_plug_id: connection.sourceHandle ?? "",
        target_module_id: connection.target,
        target_plug_id: connection.targetHandle ?? "",
        label: typeof connection.label === "string" ? connection.label : "",
      })),
    })),
  };
}

export function fromCanvasGraph(canvas: CanvasGraphDto): Record<string, Board> {
  return Object.fromEntries(
    canvas.boards.map((board) => [
      pathKeyFromBoardId(board.id, canvas.root_board_id),
      {
        mode: board.mode,
        nodes: [
          ...board.bounded_contexts.map((context): Node => ({
            id: context.id,
            type: "context",
            position: context.position,
            width: context.size.width,
            height: context.size.height,
            data: {
              label: context.name,
              summary: context.summary,
              opacity: context.opacity,
              collapsed: context.collapsed,
              childIds: context.child_ids,
              nestedBoardId: context.nested_board_id ?? undefined,
            },
          })),
          ...board.modules.map((module): Node => ({
            id: module.id,
            type: "module",
            draggable: module.kind === "note" ? false : undefined,
            position: module.position,
            data: {
              label: module.name,
              responsibility: module.responsibility,
              kind: module.kind,
              plugs: module.plugs.map(plugFromDto),
            },
          })),
          ...board.boundaries.map((boundary): Node => ({
            id: boundary.id,
            type: "boundary",
            draggable: false,
            position: boundary.position,
            data: {
              name: boundary.name,
              kind: boundary.kind,
            },
          })),
          ...board.artifacts.map((artifact): Node => ({
            id: artifact.id,
            type: "artifact",
            position: artifact.position,
            data: {
              label: artifact.name,
              kind: artifact.kind,
              targetType: artifact.target_type,
              targetId: artifact.target_id,
              url: artifact.url,
              description: artifact.description,
            },
          })),
        ],
        edges: board.connections.map((connection) =>
          makeEdge(
            connection.id,
            connection.source_module_id,
            connection.source_plug_id,
            connection.target_module_id,
            connection.target_plug_id,
          ),
        ),
      },
    ]),
  );
}

export async function fetchDesigns(): Promise<DesignListDto> {
  const response = await fetch(`${apiBase}/designs?limit=50`);
  if (!response.ok) throw new Error("Failed to fetch designs");
  return (await response.json()) as DesignListDto;
}

export async function createBackendDesign(title: string, canvas: CanvasGraphDto): Promise<DesignDto> {
  const response = await fetch(`${apiBase}/designs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, canvas }),
  });
  if (!response.ok) throw new Error("Failed to create design");
  return (await response.json()) as DesignDto;
}

export async function updateBackendDesign(id: string, canvas: CanvasGraphDto): Promise<DesignDto> {
  const response = await fetch(`${apiBase}/designs/${id}/canvas`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ canvas }),
  });
  if (!response.ok) throw new Error("Failed to update design");
  return (await response.json()) as DesignDto;
}

export function savedDesignFromBackend(design: DesignDto): SavedDesign {
  return {
    id: `backend-${design.id}`,
    backendId: design.id,
    name: design.title,
    boards: fromCanvasGraph(design.canvas),
  };
}

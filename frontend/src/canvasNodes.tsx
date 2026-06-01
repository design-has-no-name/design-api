import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";

import { moduleData } from "./canvasApi";
import type {
  ArtifactData,
  BoundaryData,
  BoundedContextData,
  Contract,
  ModuleData,
  Plug,
  Side,
} from "./canvasTypes";
import { useBoard } from "./boardContext";

const sidePosition: Record<Side, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};

function PlugView({ moduleId, plug }: { moduleId: string; plug: Plug }) {
  const board = useBoard();
  const expanded = board.expandedPlugId === plug.id;
  const handleType = plug.role === "provided" ? "target" : "source";

  const field = (key: keyof Contract) => (value: string) =>
    board.updateContract(moduleId, plug.id, { [key]: value });

  const sev = board.flagged.get(plug.id);
  const pct = `${plug.offset * 100}%`;
  const anchor =
    plug.side === "right"
      ? { left: "100%", top: pct }
      : plug.side === "left"
        ? { left: 0, top: pct }
        : plug.side === "top"
          ? { top: 0, left: pct }
          : { top: "100%", left: pct };

  return (
    <div
      className={`plug plug-${plug.side} ${plug.role} ${plug.status} ${
        sev ? `flagged-${sev}` : ""
      }`}
      style={anchor}
    >
      <Handle
        id={plug.id}
        type={handleType}
        position={sidePosition[plug.side]}
        className="plug-handle"
      />
      <span className="plug-bar" />
      <button
        type="button"
        className="plug-name nodrag"
        onClick={(e) => {
          e.stopPropagation();
          board.toggleExpand(plug.id);
        }}
      >
        {plug.name}
      </button>

      {expanded && (
        <div className="plug-card nodrag nowheel" onClick={(e) => e.stopPropagation()}>
          <div className="plug-card-head">
            <span className={`plug-card-status ${plug.status}`}>
              {plug.role === "provided" ? "Provides" : "Requires"} · {plug.status}
            </span>
            <code className="plug-card-title">{plug.name}</code>
          </div>
          {(["inputs", "outputs", "errors", "invariants"] as const).map((key) => (
            <label className="plug-card-field" key={key}>
              <span>{key}</span>
              <textarea
                rows={2}
                value={plug.contract[key]}
                placeholder={`Describe ${key}`}
                onChange={(e) => field(key)(e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

const nodeKicker = (kind: ModuleData["kind"]) =>
  ({
    client: "Client",
    external: "External",
    "flow-step": "Flow step",
    gateway: "Gateway",
    module: "Module",
    note: "Note",
    service: "Service",
    store: "Store",
  })[kind ?? "module"];

function ModuleNode({ id, data, selected }: NodeProps<Node<ModuleData>>) {
  const board = useBoard();
  const sev = board.flagged.get(id);
  const canDrill = board.drillable.has(id);
  return (
    <div
      className={`module-node kind-${data.kind ?? "module"} ${selected ? "selected" : ""} ${
        sev ? `flagged-${sev}` : ""
      } ${canDrill ? "drillable" : ""}`}
    >
      {canDrill && <span className="drill-chip">Zoom in ⤢</span>}
      <p className="node-kicker">{nodeKicker(data.kind)}</p>
      <h2>{data.label}</h2>
      <p className="node-body">{data.responsibility}</p>
      {data.plugs.map((p) => (
        <PlugView key={p.id} moduleId={id} plug={p} />
      ))}
    </div>
  );
}

function BoundaryNode({ id, data }: NodeProps<Node<BoundaryData>>) {
  const entry = data.kind === "entry";
  return (
    <div className={`boundary-node ${data.kind}`}>
      {!entry && (
        <Handle id={`${id}-h`} type="target" position={Position.Left} className="boundary-handle" />
      )}
      <span className="boundary-tag">{entry ? "In ▸" : "▸ Out"}</span>
      <code className="boundary-name">{data.name}</code>
      <span className="boundary-sub">Service boundary</span>
      {entry && (
        <Handle id={`${id}-h`} type="source" position={Position.Right} className="boundary-handle" />
      )}
    </div>
  );
}

function BoundedContextNode({ data, selected }: NodeProps<Node<BoundedContextData>>) {
  return (
    <div
      className={`context-node ${data.collapsed ? "collapsed" : ""} ${selected ? "selected" : ""}`}
      style={{ opacity: data.opacity }}
    >
      <span className="node-kicker">Bounded context</span>
      <h2>{data.label}</h2>
      <p>
        {data.summary ||
          `${data.childIds.length} module${data.childIds.length === 1 ? "" : "s"} grouped`}
      </p>
      <span className="drill-chip">Zoom in ⤢</span>
    </div>
  );
}

function ArtifactNode({ data, selected }: NodeProps<Node<ArtifactData>>) {
  return (
    <div className={`artifact-node ${data.kind} ${selected ? "selected" : ""}`}>
      <span className="node-kicker">
        {data.kind === "image" ? "Image artifact" : "Link artifact"}
      </span>
      <h2>{data.label}</h2>
      {data.kind === "image" && data.url && <img src={data.url} alt="" />}
      <p>{data.description || `${data.targetType}: ${data.targetId}`}</p>
      {data.url && (
        <a href={data.url} target="_blank" rel="noreferrer" className="nodrag">
          Open artifact
        </a>
      )}
    </div>
  );
}

export const nodeTypes = {
  module: ModuleNode,
  boundary: BoundaryNode,
  context: BoundedContextNode,
  artifact: ArtifactNode,
};

export const labelForNode = (node: Node) => {
  if (node.type === "context") return (node.data as BoundedContextData).label;
  if (node.type === "artifact") return (node.data as ArtifactData).label;
  if (node.type === "boundary") return (node.data as BoundaryData).name;
  return moduleData(node).label;
};

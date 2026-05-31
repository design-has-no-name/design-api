import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  ViewportPortal,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import "./App.css";
import { getHelperLines, type DistanceBadge } from "./alignment";

type Side = "left" | "right" | "top" | "bottom";
type Role = "provided" | "required";
type Status = "defined" | "draft" | "missing";

type Contract = {
  inputs: string;
  outputs: string;
  errors: string;
  invariants: string;
};

type Plug = {
  id: string;
  name: string;
  side: Side;
  offset: number; // 0..1 along the edge
  role: Role;
  status: Status;
  contract: Contract;
};

type ModuleData = {
  label: string;
  responsibility: string;
  plugs: Plug[];
};

type BoundaryData = { name: string; kind: "entry" | "exit" };

const sidePosition: Record<Side, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};

// --- Board context (expand-in-place + contract edits) -----------------------

type BoardActions = {
  expandedPlugId: string | null;
  toggleExpand: (id: string) => void;
  updateContract: (moduleId: string, plugId: string, patch: Partial<Contract>) => void;
  flagged: Map<string, "hard" | "soft">;
  drillable: Set<string>;
};

const BoardContext = createContext<BoardActions | null>(null);
const useBoard = () => {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("BoardContext missing");
  return ctx;
};

// --- Plug (the seated edge interface) ---------------------------------------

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
      {plug.role === "provided" && (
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
      )}

      {plug.role === "provided" && expanded && (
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

function ModuleNode({ id, data, selected }: NodeProps<Node<ModuleData>>) {
  const board = useBoard();
  const sev = board.flagged.get(id);
  const canDrill = board.drillable.has(id);
  return (
    <div
      className={`module-node ${selected ? "selected" : ""} ${sev ? `flagged-${sev}` : ""} ${
        canDrill ? "drillable" : ""
      }`}
    >
      {canDrill && <span className="drill-chip">Zoom in ⤢</span>}
      <p className="node-kicker">Module</p>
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

const nodeTypes = { module: ModuleNode, boundary: BoundaryNode };

// --- Helper lines overlay (drawn in screen space over the flow) -------------

function HelperLines({
  horizontal,
  vertical,
}: {
  horizontal?: number;
  vertical?: number;
}) {
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const transform = useStore((s) => s.transform);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpi = window.devicePixelRatio || 1;
    canvas.width = width * dpi;
    canvas.height = height * dpi;
    ctx.scale(dpi, dpi);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#c0563f";
    ctx.lineWidth = 1;
    const [tx, ty, zoom] = transform;
    if (vertical !== undefined) {
      const x = vertical * zoom + tx;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    if (horizontal !== undefined) {
      const y = horizontal * zoom + ty;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }, [width, height, transform, horizontal, vertical]);

  return <canvas ref={ref} className="helper-lines" style={{ width, height }} />;
}

// --- URL shortener board ----------------------------------------------------

const c = (
  inputs = "",
  outputs = "",
  errors = "",
  invariants = "",
): Contract => ({ inputs, outputs, errors, invariants });

const initialNodes: Node[] = [
  {
    id: "client",
    type: "module",
    position: { x: 40, y: 240 },
    data: {
      label: "Client",
      responsibility: "Browser or app that shortens and resolves URLs.",
      plugs: [
        {
          id: "client-out",
          name: "shorten / resolve",
          side: "right",
          offset: 0.5,
          role: "required",
          status: "defined",
          contract: c(),
        },
      ],
    },
  },
  {
    id: "api",
    type: "module",
    position: { x: 340, y: 230 },
    data: {
      label: "API / Load Balancer",
      responsibility: "Terminates HTTP, routes, and rate-limits requests.",
      plugs: [
        {
          id: "api-rest",
          name: "REST /api/v1",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "defined",
          contract: c(
            "POST /api/v1/urls { url }\nGET /{code}",
            "201 { code, shortUrl }\n302 redirect to longUrl",
            "400 invalid url, 404 unknown code, 429 rate limited",
            "A code is unique and resolves to one URL forever.",
          ),
        },
        {
          id: "api-out",
          name: "calls service",
          side: "right",
          offset: 0.5,
          role: "required",
          status: "defined",
          contract: c(),
        },
      ],
    },
  },
  {
    id: "svc",
    type: "module",
    position: { x: 640, y: 230 },
    data: {
      label: "Shortener Service",
      responsibility: "Creates short codes and resolves lookups.",
      plugs: [
        {
          id: "svc-rpc",
          name: "ShortenRPC",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "draft",
          contract: c("Shorten(url)\nResolve(code)", "code / longUrl", "", ""),
        },
        {
          id: "svc-cache",
          name: "cache",
          side: "right",
          offset: 0.32,
          role: "required",
          status: "defined",
          contract: c(),
        },
        {
          id: "svc-db",
          name: "store",
          side: "right",
          offset: 0.72,
          role: "required",
          status: "defined",
          contract: c(),
        },
      ],
    },
  },
  {
    id: "cache",
    type: "module",
    position: { x: 980, y: 110 },
    data: {
      label: "Cache (Redis)",
      responsibility: "Serves hot short-code lookups.",
      plugs: [
        {
          id: "cache-kv",
          name: "KV get/set",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "defined",
          contract: c(
            "GET code\nSET code -> url, ttl",
            "longUrl | miss",
            "miss falls through to the database",
            "Read-through. Entries expire on a bounded TTL.",
          ),
        },
      ],
    },
  },
  {
    id: "db",
    type: "module",
    position: { x: 980, y: 360 },
    data: {
      label: "Key-Value DB",
      responsibility: "Durable code to URL mapping.",
      plugs: [
        {
          id: "db-kv",
          name: "KV store",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "defined",
          contract: c(
            "PUT code -> url\nGET code",
            "url",
            "404 unknown code",
            "Write-once mapping. A code is never reassigned.",
          ),
        },
      ],
    },
  },
];

const edge = (id: string, source: string, sh: string, target: string, th: string): Edge => ({
  id,
  source,
  target,
  sourceHandle: sh,
  targetHandle: th,
  markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: "#8a8a86" },
});

const initialEdges: Edge[] = [
  edge("e-client-api", "client", "client-out", "api", "api-rest"),
  edge("e-api-svc", "api", "api-out", "svc", "svc-rpc"),
  edge("e-svc-cache", "svc", "svc-cache", "cache", "cache-kv"),
  edge("e-svc-db", "svc", "svc-db", "db", "db-kv"),
];

// Lower-level design inside the Shortener Service. The parent's interfaces
// (ShortenRPC in, cache and store out) appear as the boundary of this level.
const svcInternalNodes: Node[] = [
  {
    id: "bnd-rpc",
    type: "boundary",
    draggable: false,
    position: { x: 0, y: 230 },
    data: { name: "ShortenRPC", kind: "entry" },
  },
  {
    id: "codegen",
    type: "module",
    position: { x: 210, y: 210 },
    data: {
      label: "Code Generator",
      responsibility: "Allocates a unique id and drives the shorten flow.",
      plugs: [
        {
          id: "cg-generate",
          name: "Generate",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "defined",
          contract: c("Shorten(url)\nResolve(code)", "code / longUrl", "invalid url", "Ids are monotonic; codes are stable."),
        },
        { id: "cg-enc", name: "encode", side: "right", offset: 0.32, role: "required", status: "defined", contract: c() },
        { id: "cg-persist", name: "persist", side: "right", offset: 0.72, role: "required", status: "defined", contract: c() },
      ],
    },
  },
  {
    id: "encoder",
    type: "module",
    position: { x: 560, y: 90 },
    data: {
      label: "Base62 Encoder",
      responsibility: "Turns a numeric id into a short code.",
      plugs: [
        {
          id: "enc-encode",
          name: "Encode",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "draft",
          contract: c("Encode(id)", "code (string)", "", ""),
        },
      ],
    },
  },
  {
    id: "storeadp",
    type: "module",
    position: { x: 560, y: 300 },
    data: {
      label: "Store Adapter",
      responsibility: "Reads and writes the code-to-URL mapping.",
      plugs: [
        {
          id: "sa-persist",
          name: "Persist",
          side: "left",
          offset: 0.5,
          role: "provided",
          status: "defined",
          contract: c("Put(code, url)\nGet(code)", "url", "404 unknown code", "Write-once mapping."),
        },
        { id: "sa-cache", name: "cache", side: "right", offset: 0.32, role: "required", status: "defined", contract: c() },
        { id: "sa-store", name: "store", side: "right", offset: 0.72, role: "required", status: "defined", contract: c() },
      ],
    },
  },
  {
    id: "bnd-cache",
    type: "boundary",
    draggable: false,
    position: { x: 900, y: 300 },
    data: { name: "cache", kind: "exit" },
  },
  {
    id: "bnd-store",
    type: "boundary",
    draggable: false,
    position: { x: 900, y: 410 },
    data: { name: "store", kind: "exit" },
  },
];

const svcInternalEdges: Edge[] = [
  edge("ie-rpc-cg", "bnd-rpc", "bnd-rpc-h", "codegen", "cg-generate"),
  edge("ie-cg-enc", "codegen", "cg-enc", "encoder", "enc-encode"),
  edge("ie-cg-persist", "codegen", "cg-persist", "storeadp", "sa-persist"),
  edge("ie-st-cache", "storeadp", "sa-cache", "bnd-cache", "bnd-cache-h"),
  edge("ie-st-store", "storeadp", "sa-store", "bnd-store", "bnd-store-h"),
];

type Board = { nodes: Node[]; edges: Edge[] };

const initialBoards: Record<string, Board> = {
  "": { nodes: initialNodes, edges: initialEdges },
  svc: { nodes: svcInternalNodes, edges: svcInternalEdges },
};

// --- Strict mode: review a design against ENGINEERING.md --------------------

type Severity = "hard" | "soft";
type Finding = { id: string; severity: Severity; targetId: string; title: string; why: string };
type ReviewResult = { findings: Finding[]; graphOk: boolean; leakClean: boolean };

function findCycle(adj: Map<string, string[]>): string[] | null {
  const color = new Map<string, number>(); // 0 unseen, 1 in-stack, 2 done
  const stack: string[] = [];
  let cyc: string[] | null = null;
  const dfs = (u: string) => {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      if (cyc) return;
      const cv = color.get(v) ?? 0;
      if (cv === 0) dfs(v);
      else if (cv === 1) {
        cyc = stack.slice(stack.indexOf(v)).concat(v);
        return;
      }
    }
    stack.pop();
    color.set(u, 2);
  };
  for (const u of adj.keys()) {
    if (cyc) break;
    if ((color.get(u) ?? 0) === 0) dfs(u);
  }
  return cyc;
}

const moduleData = (n: Node) => n.data as ModuleData;

function reviewDesign(nodes: Node[], edges: Edge[], level: number): ReviewResult {
  const findings: Finding[] = [];
  const mods = nodes.filter((n) => n.type === "module");
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const plugIndex = new Map<string, { plug: Plug; moduleId: string }>();
  for (const n of mods) {
    for (const p of moduleData(n).plugs) plugIndex.set(p.id, { plug: p, moduleId: n.id });
  }

  // 1. Typed boundary. Level-aware: a contract is optional at a high level and
  // required once you zoom into the component level (the user's distinction).
  const typedHard = level >= 1;
  for (const e of edges) {
    const info = e.targetHandle ? plugIndex.get(e.targetHandle) : undefined;
    if (info && info.plug.role === "provided" && info.plug.status !== "defined") {
      findings.push({
        id: `typed-${info.plug.id}`,
        severity: typedHard ? "hard" : "soft",
        targetId: info.plug.id,
        title: typedHard
          ? `Untyped boundary: ${info.plug.name}`
          : `Define when deeper: ${info.plug.name}`,
        why: typedHard
          ? `${info.plug.name} carries traffic but its contract is ${info.plug.status}. ENGINEERING.md §3: every boundary is a typed, validated contract.`
          : `${info.plug.name} is ${info.plug.status}. Fine at a high level; define the contract when you zoom into this module. ENGINEERING.md §3 applies at the component level.`,
      });
    }
  }

  // 2. Graph integrity (hard): dependencies point one way, no cycles.
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) adj.get(e.source)?.push(e.target);
  const cycle = findCycle(adj);
  if (cycle) {
    findings.push({
      id: "graph-cycle",
      severity: "hard",
      targetId: cycle[0],
      title: "Dependency cycle",
      why: `${cycle.map((id) => (byId.get(id)?.data as { label?: string } | undefined)?.label ?? id).join(" -> ")} form a cycle. ENGINEERING.md §2: dependencies point one way.`,
    });
  }

  // 3. Shallow / pass-through (soft): one interface in, one out, nothing hidden.
  for (const n of mods) {
    const plugs = moduleData(n).plugs;
    const provided = plugs.filter((p) => p.role === "provided").length;
    const required = plugs.filter((p) => p.role === "required").length;
    if (provided === 1 && required === 1) {
      findings.push({
        id: `shallow-${n.id}`,
        severity: "soft",
        targetId: n.id,
        title: `Confirm depth: ${moduleData(n).label}`,
        why: `${moduleData(n).label} exposes one interface and forwards to one other. Confirm it hides real work (deep), not just passing through. A prompt, not a verdict.`,
      });
    }
  }

  // 4. Information leakage (soft): a storage type surfacing on a public interface.
  const isStorage = (n: Node) => /\b(db|cache|store|database)\b/i.test(moduleData(n).label);
  const typesOf = (text: string) => text.match(/\b[A-Z][a-z][A-Za-z0-9]+\b/g) ?? [];
  const providedTypes = (n: Node) =>
    new Set(
      moduleData(n)
        .plugs.filter((p) => p.role === "provided")
        .flatMap((p) => [...typesOf(p.contract.inputs), ...typesOf(p.contract.outputs)]),
    );
  const storageTypes = new Set<string>();
  for (const n of mods) if (isStorage(n)) for (const t of providedTypes(n)) storageTypes.add(t);
  let leakClean = true;
  for (const n of mods) {
    if (isStorage(n)) continue;
    for (const t of providedTypes(n)) {
      if (storageTypes.has(t)) {
        leakClean = false;
        findings.push({
          id: `leak-${n.id}-${t}`,
          severity: "soft",
          targetId: n.id,
          title: `Possible leak: ${t}`,
          why: `${t} appears on ${moduleData(n).label}'s public interface and on a storage interface. ENGINEERING.md §3: keep API types separate from storage types.`,
        });
      }
    }
  }

  return { findings, graphOk: !cycle, leakClean };
}

// --- Command palette --------------------------------------------------------

type Command = { id: string; label: string; run: () => void };

function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const filtered = commands.filter((cmd) =>
    cmd.label.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input
          className="palette-input"
          autoFocus
          placeholder="Type a command. Try add module, fit, export."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && filtered[0]) {
              filtered[0].run();
              onClose();
            }
            if (e.key === "Escape") onClose();
          }}
        />
        <ul className="palette-list">
          {filtered.map((cmd) => (
            <li key={cmd.id}>
              <button
                type="button"
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
              >
                {cmd.label}
              </button>
            </li>
          ))}
          {filtered.length === 0 && <li className="palette-empty">No commands</li>}
        </ul>
      </div>
    </div>
  );
}

// --- Strict review panel ----------------------------------------------------

function StrictPanel({
  findings,
  graphOk,
  leakClean,
  onDismiss,
  onClose,
}: {
  findings: Finding[];
  graphOk: boolean;
  leakClean: boolean;
  onDismiss: (id: string) => void;
  onClose: () => void;
}) {
  const hard = findings.filter((f) => f.severity === "hard");
  const soft = findings.filter((f) => f.severity === "soft");

  const row = (f: Finding) => (
    <div className={`strict-finding ${f.severity}`} key={f.id}>
      <div className="strict-finding-head">
        <span className="strict-dot" />
        <strong>{f.title}</strong>
        <button type="button" className="strict-dismiss" onClick={() => onDismiss(f.id)}>
          ×
        </button>
      </div>
      <p>{f.why}</p>
    </div>
  );

  return (
    <aside className="strict-panel">
      <div className="strict-head">
        <span className="node-kicker">Review · ENGINEERING.md</span>
        <button type="button" className="inspector-close" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="strict-summary">
        {hard.length} to fix · {soft.length} to consider
      </p>

      {hard.length > 0 && <p className="strict-group hard">Must fix</p>}
      {hard.map(row)}
      {soft.length > 0 && <p className="strict-group soft">Consider</p>}
      {soft.map(row)}

      <p className="strict-group ok">Passing</p>
      <ul className="strict-pass">
        <li className={graphOk ? "ok" : "no"}>
          {graphOk ? "✓" : "✗"} Dependencies point one way (no cycles)
        </li>
        <li className={leakClean ? "ok" : "no"}>
          {leakClean ? "✓" : "✗"} No storage types leaked across a boundary
        </li>
      </ul>
      <p className="strict-foot">Advisory only. Nothing is blocked.</p>
    </aside>
  );
}

// --- Workspace --------------------------------------------------------------

let idSeq = 100;

function Workspace() {
  const [boards, setBoards] = useState<Record<string, Board>>(initialBoards);
  const [path, setPath] = useState<string[]>([]);
  const [pathLabels, setPathLabels] = useState<string[]>([]);
  const [expandedPlugId, setExpandedPlugId] = useState<string | null>(null);
  const [hLine, setHLine] = useState<number | undefined>();
  const [vLine, setVLine] = useState<number | undefined>();
  const [badges, setBadges] = useState<DistanceBadge[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [strict, setStrict] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const { screenToFlowPosition, fitView } = useReactFlow();

  const pathKey = path.join("/");
  const current = boards[pathKey] ?? { nodes: [], edges: [] };
  const nodes = current.nodes;
  const edges = current.edges;

  const setNodes = useCallback(
    (updater: Node[] | ((ns: Node[]) => Node[])) =>
      setBoards((bs) => {
        const b = bs[pathKey] ?? { nodes: [], edges: [] };
        const next = typeof updater === "function" ? updater(b.nodes) : updater;
        return { ...bs, [pathKey]: { ...b, nodes: next } };
      }),
    [pathKey],
  );
  const setEdges = useCallback(
    (updater: Edge[] | ((es: Edge[]) => Edge[])) =>
      setBoards((bs) => {
        const b = bs[pathKey] ?? { nodes: [], edges: [] };
        const next = typeof updater === "function" ? updater(b.edges) : updater;
        return { ...bs, [pathKey]: { ...b, edges: next } };
      }),
    [pathKey],
  );

  const drillable = useMemo(() => {
    const set = new Set<string>();
    for (const n of nodes) if (boards[[...path, n.id].join("/")]) set.add(n.id);
    return set;
  }, [nodes, boards, path]);

  const enterModule = useCallback((id: string, label: string) => {
    setPath((p) => [...p, id]);
    setPathLabels((l) => [...l, label]);
    setExpandedPlugId(null);
    setHLine(undefined);
    setVLine(undefined);
  }, []);
  const goToLevel = useCallback((i: number) => {
    setPath((p) => p.slice(0, i));
    setPathLabels((l) => l.slice(0, i));
    setExpandedPlugId(null);
  }, []);

  const review = useMemo(() => reviewDesign(nodes, edges, path.length), [nodes, edges, path]);
  const findings = useMemo(
    () => (strict ? review.findings.filter((f) => !dismissed.has(f.id)) : []),
    [strict, review, dismissed],
  );
  const flagged = useMemo(() => {
    const map = new Map<string, "hard" | "soft">();
    for (const f of findings) if (map.get(f.targetId) !== "hard") map.set(f.targetId, f.severity);
    return map;
  }, [findings]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      let nextH: number | undefined;
      let nextV: number | undefined;
      let nextBadges: DistanceBadge[] = [];

      if (
        changes.length === 1 &&
        changes[0].type === "position" &&
        changes[0].dragging &&
        changes[0].position
      ) {
        const change = changes[0];
        const dragged = nodes.find((n) => n.id === change.id);
        if (dragged && change.position) {
          const helpers = getHelperLines(dragged, change.position, nodes);
          if (helpers.snapX !== undefined) change.position.x = helpers.snapX;
          if (helpers.snapY !== undefined) change.position.y = helpers.snapY;
          nextH = helpers.horizontal;
          nextV = helpers.vertical;
          nextBadges = helpers.badges;
        }
      }

      setHLine(nextH);
      setVLine(nextV);
      setBadges(nextBadges);
      setNodes((ns) => applyNodeChanges(changes, ns));
    },
    [nodes],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => setEdges((es) => applyEdgeChanges(changes, es)),
    [],
  );

  const board: BoardActions = useMemo(
    () => ({
      expandedPlugId,
      flagged,
      drillable,
      toggleExpand: (id) => setExpandedPlugId((cur) => (cur === id ? null : id)),
      updateContract: (moduleId, plugId, patch) =>
        setNodes((ns) =>
          ns.map((n) => {
            if (n.id !== moduleId) return n;
            const data = n.data as ModuleData;
            return {
              ...n,
              data: {
                ...data,
                plugs: data.plugs.map((p) =>
                  p.id === plugId ? { ...p, contract: { ...p.contract, ...patch } } : p,
                ),
              },
            };
          }),
        ),
    }),
    [expandedPlugId, flagged, drillable],
  );

  const addModule = useCallback(
    (position?: { x: number; y: number }) => {
      const id = `mod-${idSeq++}`;
      const pos =
        position ??
        screenToFlowPosition({ x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 });
      setNodes((ns) =>
        ns.concat({
          id,
          type: "module",
          position: pos,
          data: { label: "New module", responsibility: "", plugs: [] },
        }),
      );
    },
    [screenToFlowPosition],
  );

  const commands: Command[] = useMemo(
    () => [
      { id: "add", label: "Add module", run: () => addModule() },
      { id: "strict", label: "Toggle strict review", run: () => setStrict((s) => !s) },
      { id: "fit", label: "Fit to screen", run: () => fitView({ padding: 0.18 }) },
      {
        id: "export",
        label: "Export to Mermaid (copy)",
        run: () => {
          const lines = ["flowchart LR"];
          for (const e of edges) lines.push(`  ${e.source} --> ${e.target}`);
          void navigator.clipboard?.writeText(lines.join("\n"));
        },
      },
    ],
    [addModule, fitView, edges],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        document.activeElement instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (typing) return;
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setExpandedPlugId(null);
      }
      if (e.key === "n") addModule();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addModule]);

  return (
    <BoardContext.Provider value={board}>
      <main className="app-shell">
        <aside className="sidebar">
          <p className="eyebrow">Design board</p>
          <h1>A URL shortener, in plugs and wires.</h1>
          <p>
            Each module exposes interfaces as plugs seated on its edge. A wire
            runs from a caller&rsquo;s plug to the interface it depends on. Click
            a plug to open its contract. Drag a module to see the alignment
            guides.
          </p>
          <div className="legend">
            <p className="legend-title">Interface status</p>
            <span className="legend-item defined">Defined</span>
            <span className="legend-item draft">Draft</span>
            <span className="legend-item missing">Missing</span>
          </div>
          <p className="hint">
            Double-click a module marked <strong>Zoom in</strong> to open its
            lower level. Drag to align. Press <kbd>⌘K</kbd> for commands.
          </p>
        </aside>

        <section
          className="canvas-panel"
          aria-label="System design board"
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).classList.contains("react-flow__pane")) {
              addModule(screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }
          }}
        >
          <nav className="breadcrumb">
            <button
              type="button"
              onClick={() => goToLevel(0)}
              className={path.length === 0 ? "current" : ""}
            >
              URL shortener
            </button>
            {pathLabels.map((label, i) => (
              <span key={`${label}-${i}`} className="crumb">
                <span className="sep">›</span>
                <button
                  type="button"
                  onClick={() => goToLevel(i + 1)}
                  className={i === pathLabels.length - 1 ? "current" : ""}
                >
                  {label}
                </button>
              </span>
            ))}
          </nav>

          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onPaneClick={() => setExpandedPlugId(null)}
            onNodeDoubleClick={(_, node) => {
              if (drillable.has(node.id)) enterModule(node.id, moduleData(node).label);
            }}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            minZoom={0.2}
            maxZoom={1.6}
            nodesConnectable={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              id="grid-fine"
              variant={BackgroundVariant.Lines}
              gap={22}
              lineWidth={1}
              color="#ededea"
            />
            <Background
              id="grid-coarse"
              variant={BackgroundVariant.Lines}
              gap={110}
              lineWidth={1}
              color="#e5e5e1"
            />
            <Controls />
            <HelperLines horizontal={hLine} vertical={vLine} />
            <ViewportPortal>
              {badges.map((b, i) => (
                <div
                  key={i}
                  className="distance-badge"
                  style={{ transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -50%)` }}
                >
                  {b.value}
                </div>
              ))}
            </ViewportPortal>
          </ReactFlow>

          <div className="toolbar">
            <button type="button" onClick={() => addModule()}>
              + Module <kbd>N</kbd>
            </button>
            <button
              type="button"
              className={`toolbar-toggle ${strict ? "on" : ""}`}
              aria-pressed={strict}
              onClick={() => setStrict((s) => !s)}
            >
              Strict {strict ? "on" : "off"}
            </button>
            <button type="button" className="toolbar-k" onClick={() => setPaletteOpen(true)}>
              ⌘K
            </button>
          </div>

          {strict && (
            <StrictPanel
              findings={findings}
              graphOk={review.graphOk}
              leakClean={review.leakClean}
              onDismiss={(id) => setDismissed((d) => new Set(d).add(id))}
              onClose={() => setStrict(false)}
            />
          )}
        </section>
      </main>

      {paletteOpen && (
        <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />
      )}
    </BoardContext.Provider>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}

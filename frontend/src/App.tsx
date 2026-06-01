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

type InterfaceTemplate = {
  id: string;
  label: string;
  description: string;
  name: string;
  role: Role;
  side: Side;
  contract: Contract;
};

type ModuleData = {
  label: string;
  responsibility: string;
  plugs: Plug[];
  kind?: "module" | "gateway" | "service" | "store" | "external" | "client" | "note";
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

const interfaceOffsets = (index: number, total: number) => {
  if (total === 1) return 0.5;
  const min = 0.28;
  const max = 0.72;
  return min + ((max - min) * index) / (total - 1);
};

const withEvenSideOffsets = (plugs: Plug[], side: Side) => {
  const sidePlugs = plugs.filter((plug) => plug.side === side);
  let sideIndex = 0;
  return plugs.map((plug) => {
    if (plug.side !== side) return plug;
    const offset = interfaceOffsets(sideIndex, sidePlugs.length);
    sideIndex += 1;
    return { ...plug, offset };
  });
};

const plug = (
  id: string,
  name: string,
  side: Side,
  role: Role,
  status: Status,
  contract = c(),
  offset = 0.5,
): Plug => ({ id, name, side, role, status, contract, offset });

const interfaceTemplates: InterfaceTemplate[] = [
  {
    id: "http",
    label: "HTTP API",
    description: "Request/response endpoint with status-code failures.",
    name: "REST API",
    role: "provided",
    side: "right",
    contract: c(
      "METHOD /path\nHeaders: Authorization, X-Tenant-Id\nBody: { ... }",
      "2xx { ... }",
      "400 validation, 401 unauthorized, 403 forbidden, 429 rate limited, 5xx upstream",
      "Requests are authenticated, tenant-scoped, and idempotent where retried.",
    ),
  },
  {
    id: "rpc",
    label: "RPC",
    description: "Internal service call with typed request and response.",
    name: "ServiceRPC",
    role: "provided",
    side: "right",
    contract: c(
      "CommandName(input)",
      "Result | domain error",
      "timeout, unavailable, invalid argument",
      "Caller handles retries with a bounded timeout.",
    ),
  },
  {
    id: "event",
    label: "Event",
    description: "Async domain event emitted after state changes.",
    name: "DomainEvent",
    role: "provided",
    side: "right",
    contract: c(
      "event_type, event_id, occurred_at, tenant_id, payload",
      "ack",
      "duplicate event, poison message, schema mismatch",
      "Events are immutable and consumers are idempotent.",
    ),
  },
  {
    id: "queue",
    label: "Queue message",
    description: "Background work item with retries and dead-letter behavior.",
    name: "WorkQueue",
    role: "provided",
    side: "right",
    contract: c(
      "job_id, tenant_id, attempt, payload",
      "ack | retry | dead-letter",
      "max retries exceeded, invalid payload, worker timeout",
      "Jobs are safe to retry and carry a correlation id.",
    ),
  },
  {
    id: "db",
    label: "DB query",
    description: "Persistence boundary hidden behind the owning module.",
    name: "Repository",
    role: "provided",
    side: "right",
    contract: c(
      "query/update intent, tenant scope, transaction context",
      "domain object | not found | conflict",
      "constraint violation, serialization failure, unavailable database",
      "Only the repository layer touches this storage interface.",
    ),
  },
  {
    id: "cache",
    label: "Cache operation",
    description: "Read-through or write-through cache contract.",
    name: "CacheOps",
    role: "provided",
    side: "right",
    contract: c(
      "GET key\nSET key -> value, ttl\nDEL key",
      "hit(value) | miss | ack",
      "stale entry, eviction, unavailable cache",
      "Cache misses must fall back to the source of truth.",
    ),
  },
  {
    id: "object-storage",
    label: "Object storage",
    description: "Blob/object upload or retrieval boundary.",
    name: "ObjectStore",
    role: "provided",
    side: "right",
    contract: c(
      "PUT object, metadata\nGET object_key\nDELETE object_key",
      "object_key, etag, signed_url",
      "too large, unsupported type, missing object, permission denied",
      "Objects are encrypted, tenant-scoped, and lifecycle-managed.",
    ),
  },
  {
    id: "auth",
    label: "Auth / OAuth",
    description: "Identity and authorization boundary.",
    name: "Auth",
    role: "provided",
    side: "right",
    contract: c(
      "token, provider claims, requested scopes",
      "subject, tenant, scopes, expiry",
      "invalid token, expired token, missing scope",
      "No downstream module trusts identity without validated claims.",
    ),
  },
  {
    id: "telemetry",
    label: "Telemetry",
    description: "Metrics, logs, traces, or audit export.",
    name: "Telemetry",
    role: "provided",
    side: "right",
    contract: c(
      "trace_id, span, metric, log event, audit event",
      "accepted",
      "dropped event, sampling, exporter unavailable",
      "No secrets or raw user content are emitted in telemetry.",
    ),
  },
];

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
    position: { x: 480, y: 230 },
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
    position: { x: 920, y: 230 },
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
    position: { x: 1360, y: 110 },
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
    position: { x: 1360, y: 360 },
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

const expenseNodes: Node[] = [
  {
    id: "expense-client",
    type: "module",
    position: { x: 0, y: 300 },
    data: {
      label: "Client Apps",
      responsibility: "Chat interface and user dashboard for expenses and insights.",
      kind: "client",
      plugs: [
        plug("expense-client-api", "HTTP + SSE", "right", "required", "defined"),
      ],
    },
  },
  {
    id: "expense-gateway",
    type: "module",
    position: { x: 440, y: 270 },
    data: {
      label: "NGINX Gateway",
      responsibility: "Validates JWTs, rate-limits requests, and routes traffic.",
      kind: "gateway",
      plugs: [
        plug("gateway-public", "Public API", "left", "provided", "defined", c(), 0.5),
        plug("gateway-auth", "JWT validation", "right", "required", "defined", c(), 0.28),
        plug("gateway-files", "file APIs", "right", "required", "defined", c(), 0.5),
        plug("gateway-insights", "chat + insights", "right", "required", "defined", c(), 0.72),
      ],
    },
  },
  {
    id: "auth-service",
    type: "module",
    position: { x: 900, y: 80 },
    data: {
      label: "Auth Service",
      responsibility: "Validates OAuth identity and issues internal JWT claims.",
      kind: "service",
      plugs: [
        plug(
          "auth-validate",
          "ValidateJWT",
          "left",
          "provided",
          "defined",
          c("JWT", "subject, tenant, scopes", "401 invalid token", "JWT claims are tenant-scoped."),
        ),
        plug("auth-google", "OAuth", "top", "required", "defined"),
        plug("auth-userdb", "user details", "right", "required", "defined"),
      ],
    },
  },
  {
    id: "google-oauth",
    type: "module",
    position: { x: 940, y: -160 },
    data: {
      label: "Google OAuth",
      responsibility: "External identity provider for social login.",
      kind: "external",
      plugs: [plug("google-oauth-api", "OAuth verify", "bottom", "provided", "defined")],
    },
  },
  {
    id: "user-db",
    type: "module",
    position: { x: 1340, y: 80 },
    data: {
      label: "User DB",
      responsibility: "Encrypted user profile and auth metadata.",
      kind: "store",
      plugs: [plug("user-db-sql", "TLS SQL", "left", "provided", "defined")],
    },
  },
  {
    id: "expense-service",
    type: "module",
    position: { x: 920, y: 320 },
    data: {
      label: "Expense + File Service",
      responsibility: "Owns file upload metadata, processing status, and events.",
      kind: "service",
      plugs: [
        plug(
          "expense-api",
          "Expense API",
          "left",
          "provided",
          "defined",
          c(
            "Create upload, confirm object, list expenses",
            "upload URL, expense record, status",
            "409 duplicate, 422 invalid file",
            "Files are tenant-scoped and immutable after processing.",
          ),
        ),
        plug("expense-s3", "object events", "right", "required", "defined", c(), 0.28),
        plug("expense-db", "expense DB", "right", "required", "defined", c(), 0.5),
        plug("expense-etl", "processing event", "bottom", "required", "draft"),
      ],
    },
  },
  {
    id: "object-storage",
    type: "module",
    position: { x: 1420, y: 270 },
    data: {
      label: "Object Storage",
      responsibility: "Stores original documents with encryption and lifecycle policy.",
      kind: "store",
      plugs: [plug("object-storage-api", "S3 object", "left", "provided", "defined")],
    },
  },
  {
    id: "expense-db",
    type: "module",
    position: { x: 1420, y: 430 },
    data: {
      label: "Expense DB",
      responsibility: "Encrypted metadata, processing status, and audit trail.",
      kind: "store",
      plugs: [plug("expense-db-sql", "TLS SQL", "left", "provided", "defined")],
    },
  },
  {
    id: "etl-pipeline",
    type: "module",
    position: { x: 920, y: 640 },
    data: {
      label: "ETL Pipeline",
      responsibility: "Extracts, normalizes, and classifies expense data.",
      kind: "service",
      plugs: [
        plug("etl-events", "work queue", "top", "provided", "draft"),
        plug("etl-insights", "structured data", "bottom", "required", "defined"),
      ],
    },
  },
  {
    id: "insights-service",
    type: "module",
    position: { x: 500, y: 640 },
    data: {
      label: "Insights Service",
      responsibility: "Answers user questions and serves dashboards from prepared data.",
      kind: "service",
      plugs: [
        plug("insights-api", "Insights API", "left", "provided", "defined", c(), 0.32),
        plug("insights-cache", "cached query", "left", "required", "defined", c(), 0.72),
        plug("insights-data", "prepared facts", "right", "provided", "defined"),
      ],
    },
  },
  {
    id: "redis-cache",
    type: "module",
    position: { x: 120, y: 720 },
    data: {
      label: "Redis Cache",
      responsibility: "Caches frequent insight and query responses.",
      kind: "store",
      plugs: [plug("redis-query", "cache ops", "right", "provided", "defined")],
    },
  },
  {
    id: "analytics-db",
    type: "module",
    position: { x: 500, y: 900 },
    data: {
      label: "Analytics DB",
      responsibility: "Stores normalized expense facts for insight queries.",
      kind: "store",
      plugs: [plug("analytics-write", "structured facts", "top", "provided", "defined")],
    },
  },
  {
    id: "observability",
    type: "module",
    position: { x: 980, y: 920 },
    data: {
      label: "Observability Stack",
      responsibility: "Metrics, logs, traces, alerts, and telemetry export.",
      kind: "external",
      plugs: [plug("otel-ingest", "OTel ingest", "left", "provided", "defined")],
    },
  },
  {
    id: "note-client",
    type: "module",
    draggable: false,
    position: { x: -10, y: 170 },
    data: {
      label: "Decision",
      responsibility: "Self-hosted UI calls APIs directly; avoid hidden manual load paths.",
      kind: "note",
      plugs: [],
    },
  },
  {
    id: "note-storage",
    type: "module",
    draggable: false,
    position: { x: 1420, y: 120 },
    data: {
      label: "Security",
      responsibility: "Object storage and databases require TLS, encryption, and lifecycle policy.",
      kind: "note",
      plugs: [],
    },
  },
  {
    id: "note-performance",
    type: "module",
    draggable: false,
    position: { x: 120, y: 860 },
    data: {
      label: "Performance",
      responsibility: "Cache frequent queries; precompute expensive dashboard aggregations.",
      kind: "note",
      plugs: [],
    },
  },
];

const expenseEdges: Edge[] = [
  edge(
    "expense-client-gateway",
    "expense-client",
    "expense-client-api",
    "expense-gateway",
    "gateway-public",
  ),
  edge("gateway-auth", "expense-gateway", "gateway-auth", "auth-service", "auth-validate"),
  edge("auth-google", "auth-service", "auth-google", "google-oauth", "google-oauth-api"),
  edge("auth-user-db", "auth-service", "auth-userdb", "user-db", "user-db-sql"),
  edge("gateway-files", "expense-gateway", "gateway-files", "expense-service", "expense-api"),
  edge(
    "gateway-insights",
    "expense-gateway",
    "gateway-insights",
    "insights-service",
    "insights-api",
  ),
  edge(
    "expense-object-storage",
    "expense-service",
    "expense-s3",
    "object-storage",
    "object-storage-api",
  ),
  edge("expense-db", "expense-service", "expense-db", "expense-db", "expense-db-sql"),
  edge("expense-etl", "expense-service", "expense-etl", "etl-pipeline", "etl-events"),
  edge("etl-insights", "etl-pipeline", "etl-insights", "insights-service", "insights-data"),
  edge("insights-cache", "insights-service", "insights-cache", "redis-cache", "redis-query"),
  edge(
    "insights-analytics-db",
    "insights-service",
    "insights-data",
    "analytics-db",
    "analytics-write",
  ),
  edge("otel-export", "etl-pipeline", "etl-insights", "observability", "otel-ingest"),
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
    position: { x: 300, y: 210 },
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
    position: { x: 760, y: 90 },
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
    position: { x: 760, y: 300 },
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
    position: { x: 1180, y: 300 },
    data: { name: "cache", kind: "exit" },
  },
  {
    id: "bnd-store",
    type: "boundary",
    draggable: false,
    position: { x: 1180, y: 410 },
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
type SavedDesign = {
  id: string;
  name: string;
  boards: Record<string, Board>;
  backendId?: string;
};

type CanvasPositionDto = { x: number; y: number };
type InterfaceContractDto = Contract;
type InterfacePlugDto = Plug;
type ModuleNodeDto = {
  id: string;
  name: string;
  responsibility: string;
  kind: NonNullable<ModuleData["kind"]>;
  position: CanvasPositionDto;
  status: "draft" | "questioned" | "accepted";
  plugs: InterfacePlugDto[];
  nested_board_id: string | null;
};
type BoundaryNodeDto = {
  id: string;
  name: string;
  kind: BoundaryData["kind"];
  position: CanvasPositionDto;
};
type ConnectionDto = {
  id: string;
  source_module_id: string;
  source_plug_id: string;
  target_module_id: string;
  target_plug_id: string;
  label: string;
};
type CanvasBoardDto = {
  id: string;
  name: string;
  modules: ModuleNodeDto[];
  boundaries: BoundaryNodeDto[];
  connections: ConnectionDto[];
};
type CanvasGraphDto = {
  root_board_id: string;
  boards: CanvasBoardDto[];
};
type DesignDto = {
  id: string;
  title: string;
  canvas: CanvasGraphDto;
  created_at: string;
  updated_at: string;
};
type DesignListDto = {
  items: DesignDto[];
  next_cursor: string | null;
};

const savedDesigns: SavedDesign[] = [
  {
    id: "url-shortener",
    name: "URL shortener",
    boards: {
      "": { nodes: initialNodes, edges: initialEdges },
      svc: { nodes: svcInternalNodes, edges: svcInternalEdges },
    },
  },
  {
    id: "expense-insights",
    name: "Expense + Insights Platform",
    boards: {
      "": { nodes: expenseNodes, edges: expenseEdges },
    },
  },
];

const initialDesignBoards: Record<string, Record<string, Board>> = Object.fromEntries(
  savedDesigns.map((design) => [design.id, design.boards]),
) as Record<string, Record<string, Board>>;

const apiBase = `${window.location.protocol}//${window.location.hostname}:8000/api/v1`;

const boardIdFromPath = (pathKey: string) => (pathKey === "" ? "root" : pathKey);
const pathKeyFromBoardId = (boardId: string, rootBoardId: string) =>
  boardId === rootBoardId ? "" : boardId;
const childPathKey = (pathKey: string, nodeId: string) => (pathKey ? `${pathKey}/${nodeId}` : nodeId);

function toCanvasGraph(boards: Record<string, Board>): CanvasGraphDto {
  return {
    root_board_id: "root",
    boards: Object.entries(boards).map(([pathKey, board]) => ({
      id: boardIdFromPath(pathKey),
      name: pathKey === "" ? "System" : pathKey.split("/").at(-1) ?? "Board",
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
            status: "draft",
            plugs: data.plugs,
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

function fromCanvasGraph(canvas: CanvasGraphDto): Record<string, Board> {
  return Object.fromEntries(
    canvas.boards.map((board) => [
      pathKeyFromBoardId(board.id, canvas.root_board_id),
      {
        nodes: [
          ...board.modules.map((module): Node => ({
            id: module.id,
            type: "module",
            draggable: module.kind === "note" ? false : undefined,
            position: module.position,
            data: {
              label: module.name,
              responsibility: module.responsibility,
              kind: module.kind,
              plugs: module.plugs,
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
        ],
        edges: board.connections.map((connection) =>
          edge(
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

async function fetchDesigns(): Promise<DesignListDto> {
  const response = await fetch(`${apiBase}/designs?limit=50`);
  if (!response.ok) throw new Error("Failed to fetch designs");
  return (await response.json()) as DesignListDto;
}

async function createBackendDesign(title: string, canvas: CanvasGraphDto): Promise<DesignDto> {
  const response = await fetch(`${apiBase}/designs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, canvas }),
  });
  if (!response.ok) throw new Error("Failed to create design");
  return (await response.json()) as DesignDto;
}

async function updateBackendDesign(id: string, canvas: CanvasGraphDto): Promise<DesignDto> {
  const response = await fetch(`${apiBase}/designs/${id}/canvas`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ canvas }),
  });
  if (!response.ok) throw new Error("Failed to update design");
  return (await response.json()) as DesignDto;
}

function savedDesignFromBackend(design: DesignDto): SavedDesign {
  return {
    id: `backend-${design.id}`,
    backendId: design.id,
    name: design.title,
    boards: fromCanvasGraph(design.canvas),
  };
}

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

function InterfacePresetMenu({
  onChoose,
  onClose,
}: {
  onChoose: (template: InterfaceTemplate) => void;
  onClose: () => void;
}) {
  return (
    <div className="interface-menu" role="menu" aria-label="Interface presets">
      <div className="interface-menu-head">
        <span className="node-kicker">Add interface</span>
        <button type="button" onClick={onClose} aria-label="Close interface presets">
          ×
        </button>
      </div>
      {interfaceTemplates.map((template) => (
        <button
          type="button"
          role="menuitem"
          className="interface-preset"
          key={template.id}
          onClick={() => onChoose(template)}
        >
          <strong>{template.label}</strong>
          <span>{template.description}</span>
        </button>
      ))}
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
  const [designId, setDesignId] = useState(savedDesigns[0].id);
  const [designBoards, setDesignBoards] =
    useState<Record<string, Record<string, Board>>>(initialDesignBoards);
  const [remoteDesigns, setRemoteDesigns] = useState<SavedDesign[]>([]);
  const [persistedDesignIds, setPersistedDesignIds] = useState<Record<string, string>>({});
  const [syncStatus, setSyncStatus] = useState("Backend: not synced yet");
  const [path, setPath] = useState<string[]>([]);
  const [pathLabels, setPathLabels] = useState<string[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [expandedPlugId, setExpandedPlugId] = useState<string | null>(null);
  const [hLine, setHLine] = useState<number | undefined>();
  const [vLine, setVLine] = useState<number | undefined>();
  const [badges, setBadges] = useState<DistanceBadge[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [strict, setStrict] = useState(false);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [interfaceMenuOpen, setInterfaceMenuOpen] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const { screenToFlowPosition, fitView } = useReactFlow();

  const allDesigns = useMemo(() => [...savedDesigns, ...remoteDesigns], [remoteDesigns]);
  const designById = useMemo(
    () => new Map(allDesigns.map((design) => [design.id, design])),
    [allDesigns],
  );
  const currentDesign = designById.get(designId) ?? savedDesigns[0];
  const boards = designBoards[designId] ?? currentDesign.boards;
  const pathKey = path.join("/");
  const current = boards[pathKey] ?? { nodes: [], edges: [] };
  const nodes = current.nodes;
  const edges = current.edges;

  const loadBackendDesigns = useCallback(async () => {
    setSyncStatus("Backend: loading saved designs...");
    try {
      const response = await fetchDesigns();
      const loaded = response.items.map(savedDesignFromBackend);
      setRemoteDesigns(loaded);
      setDesignBoards((existing) => ({
        ...existing,
        ...Object.fromEntries(loaded.map((design) => [design.id, design.boards])),
      }));
      setPersistedDesignIds((existing) => ({
        ...existing,
        ...Object.fromEntries(
          loaded.flatMap((design) => (design.backendId ? [[design.id, design.backendId]] : [])),
        ),
      }));
      setSyncStatus(
        loaded.length === 0
          ? "Backend: no saved designs yet"
          : `Backend: loaded ${loaded.length} saved design${loaded.length === 1 ? "" : "s"}`,
      );
    } catch {
      setSyncStatus("Backend: unavailable, working locally");
    }
  }, []);

  useEffect(() => {
    void loadBackendDesigns();
  }, [loadBackendDesigns]);

  const setNodes = useCallback(
    (updater: Node[] | ((ns: Node[]) => Node[])) =>
      setDesignBoards((allBoards) => {
        const design = allBoards[designId] ?? currentDesign.boards;
        const b = design[pathKey] ?? { nodes: [], edges: [] };
        const next = typeof updater === "function" ? updater(b.nodes) : updater;
        return {
          ...allBoards,
          [designId]: { ...design, [pathKey]: { ...b, nodes: next } },
        };
      }),
    [currentDesign.boards, designId, pathKey],
  );
  const setEdges = useCallback(
    (updater: Edge[] | ((es: Edge[]) => Edge[])) =>
      setDesignBoards((allBoards) => {
        const design = allBoards[designId] ?? currentDesign.boards;
        const b = design[pathKey] ?? { nodes: [], edges: [] };
        const next = typeof updater === "function" ? updater(b.edges) : updater;
        return {
          ...allBoards,
          [designId]: { ...design, [pathKey]: { ...b, edges: next } },
        };
      }),
    [currentDesign.boards, designId, pathKey],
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
  const switchDesign = useCallback((nextDesignId: string) => {
    setDesignId(nextDesignId);
    setPath([]);
    setPathLabels([]);
    setSelectedModuleId(null);
    setExpandedPlugId(null);
    setInterfaceMenuOpen(false);
    setDismissed(new Set());
  }, []);

  const saveDesign = useCallback(async () => {
    setSyncStatus("Backend: saving...");
    try {
      const backendId = persistedDesignIds[designId] ?? currentDesign.backendId;
      const canvas = toCanvasGraph(boards);
      const saved = backendId
        ? await updateBackendDesign(backendId, canvas)
        : await createBackendDesign(currentDesign.name, canvas);
      const loadedDesign = savedDesignFromBackend(saved);
      setRemoteDesigns((existing) => [
        loadedDesign,
        ...existing.filter((design) => design.id !== loadedDesign.id),
      ]);
      setDesignBoards((existing) => ({
        ...existing,
        [designId]: boards,
        [loadedDesign.id]: loadedDesign.boards,
      }));
      setPersistedDesignIds((existing) => ({
        ...existing,
        [designId]: saved.id,
        [loadedDesign.id]: saved.id,
      }));
      setSyncStatus(`Backend: saved "${saved.title}"`);
    } catch {
      setSyncStatus("Backend: save failed");
    }
  }, [boards, currentDesign.backendId, currentDesign.name, designId, persistedDesignIds]);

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

  const addInterface = useCallback((template = interfaceTemplates[0]) => {
    if (!selectedModuleId) return;
    const plugId = `iface-${idSeq++}`;
    setNodes((ns) =>
      ns.map((node) => {
        if (node.id !== selectedModuleId || node.type !== "module") return node;
        const data = node.data as ModuleData;
        const side = template.side;
        const nextPlug: Plug = {
          id: plugId,
          name: template.name,
          side,
          offset: 0.5,
          role: template.role,
          status: "draft",
          contract: template.contract,
        };
        return {
          ...node,
          data: {
            ...data,
            plugs: withEvenSideOffsets([...data.plugs, nextPlug], side),
          },
        };
      }),
    );
    setExpandedPlugId(plugId);
    setInterfaceMenuOpen(false);
  }, [selectedModuleId]);

  const openInterfaceMenu = useCallback(() => {
    if (!selectedModuleId) return;
    setInterfaceMenuOpen((open) => !open);
  }, [selectedModuleId]);

  const exportMermaid = useCallback(() => {
    const lines = ["flowchart LR"];
    for (const e of edges) lines.push(`  ${e.source} --> ${e.target}`);
    void navigator.clipboard?.writeText(lines.join("\n"));
  }, [edges]);

  const commands: Command[] = useMemo(
    () => [
      { id: "add", label: "Add module", run: () => addModule() },
      { id: "add-interface", label: "Add interface to selected module", run: openInterfaceMenu },
      { id: "strict", label: "Toggle strict review", run: () => setStrict((s) => !s) },
      { id: "fit", label: "Fit to screen", run: () => fitView({ padding: 0.18 }) },
      { id: "export", label: "Export to Mermaid (copy)", run: exportMermaid },
      { id: "save", label: "Save design to backend", run: () => void saveDesign() },
    ],
    [addModule, openInterfaceMenu, fitView, exportMermaid, saveDesign],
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
        setInterfaceMenuOpen(false);
      }
      if (e.key === "n") addModule();
      if (e.key.toLowerCase() === "i") openInterfaceMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addModule, openInterfaceMenu]);

  return (
    <BoardContext.Provider value={board}>
      <main className={`app-shell ${toolboxOpen ? "toolbox-open" : ""}`}>
        <aside className="sidebar" aria-label="Canvas toolbox">
          <button
            type="button"
            className="toolbox-toggle"
            aria-expanded={toolboxOpen}
            aria-label={toolboxOpen ? "Collapse toolbox" : "Open toolbox"}
            onClick={() => setToolboxOpen((open) => !open)}
          >
            {toolboxOpen ? "‹" : "☰"}
          </button>

          {toolboxOpen && (
            <div className="toolbox-body">
              <div>
                <p className="eyebrow">Toolbox</p>
                <h1>Design tools</h1>
              </div>

              <label className="design-picker">
                <span>Saved design</span>
                <select value={designId} onChange={(e) => switchDesign(e.target.value)}>
                  {allDesigns.map((design) => (
                    <option value={design.id} key={design.id}>
                      {design.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="toolbox-actions">
                <button type="button" onClick={() => addModule()}>
                  + Module <kbd>N</kbd>
                </button>
                <div className="interface-action">
                  <button type="button" onClick={openInterfaceMenu} disabled={!selectedModuleId}>
                    + Interface <kbd>I</kbd>
                  </button>
                  {toolboxOpen && interfaceMenuOpen && selectedModuleId && (
                    <InterfacePresetMenu
                      onChoose={addInterface}
                      onClose={() => setInterfaceMenuOpen(false)}
                    />
                  )}
                </div>
                <button type="button" onClick={() => setStrict((s) => !s)}>
                  Strict {strict ? "on" : "off"}
                </button>
                <button type="button" onClick={() => fitView({ padding: 0.18 })}>
                  Fit board
                </button>
                <button type="button" onClick={exportMermaid}>
                  Copy Mermaid
                </button>
                <button type="button" onClick={saveDesign}>
                  Save design
                </button>
                <button type="button" onClick={() => void loadBackendDesigns()}>
                  Refresh saved
                </button>
              </div>

              <div className="toolbox-selection">
                <p className="legend-title">Selection</p>
                <span>{selectedModuleId ? "Module selected" : "Select a module to add an interface"}</span>
              </div>

              <div className="toolbox-selection">
                <p className="legend-title">Persistence</p>
                <span>{syncStatus}</span>
              </div>

              <div className="legend">
                <p className="legend-title">Interface status</p>
                <span className="legend-item defined">Defined</span>
                <span className="legend-item draft">Draft</span>
                <span className="legend-item missing">Missing</span>
              </div>

              <p className="hint">
                Double-click <strong>Zoom in</strong> modules for lower levels. Press{" "}
                <kbd>⌘K</kbd> for commands.
              </p>
            </div>
          )}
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
              {currentDesign.name}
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
            onNodeClick={(_, node) => {
              setSelectedModuleId(node.type === "module" ? node.id : null);
              setInterfaceMenuOpen(false);
            }}
            onPaneClick={() => {
              setExpandedPlugId(null);
              setSelectedModuleId(null);
              setInterfaceMenuOpen(false);
            }}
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
            <div className="interface-action">
              <button type="button" onClick={openInterfaceMenu} disabled={!selectedModuleId}>
                + Interface <kbd>I</kbd>
              </button>
              {!toolboxOpen && interfaceMenuOpen && selectedModuleId && (
                <InterfacePresetMenu
                  onChoose={addInterface}
                  onClose={() => setInterfaceMenuOpen(false)}
                />
              )}
            </div>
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

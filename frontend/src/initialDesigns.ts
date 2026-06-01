import type { Edge, Node } from "@xyflow/react";

import { makeEdge } from "./canvasApi";
import type {
  Board,
  Contract,
  InterfaceTemplate,
  Plug,
  Role,
  SavedDesign,
  Side,
  Status,
} from "./canvasTypes";

export const c = (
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

export const withEvenSideOffsets = (plugs: Plug[], side: Side) => {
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
  interfaceKind: Plug["interfaceKind"] = "data",
): Plug => ({ id, name, side, role, status, contract, offset, interfaceKind });

export const interfaceTemplates: InterfaceTemplate[] = [
  {
    id: "http",
    label: "HTTP API",
    description: "Request/response endpoint with status-code failures.",
    name: "REST API",
    role: "provided",
    side: "right",
    interfaceKind: "http",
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
    interfaceKind: "rpc",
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
    interfaceKind: "event",
    contract: c(
      "event_type, event_id, occurred_at, tenant_id, payload",
      "ack",
      "duplicate event, poison message, schema mismatch",
      "Events are immutable and consumers are idempotent.",
    ),
  },
  {
    id: "db",
    label: "DB query",
    description: "Persistence boundary hidden behind the owning module.",
    name: "Repository",
    role: "provided",
    side: "right",
    interfaceKind: "data",
    contract: c(
      "query/update intent, tenant scope, transaction context",
      "domain object | not found | conflict",
      "constraint violation, serialization failure, unavailable database",
      "Only the repository layer touches this storage interface.",
    ),
  },
  {
    id: "artifact-flow",
    label: "Flow handoff",
    description: "Product or design handoff attached to a flow step.",
    name: "FlowArtifact",
    role: "provided",
    side: "right",
    interfaceKind: "data",
    contract: c(
      "Figma frame, screenshot, or spec URL",
      "Reviewed artifact with owner and version",
      "stale artifact, missing context, broken link",
      "Artifacts should be tied to the flow step or bounded context they explain.",
    ),
  },
];

const edge = makeEdge;

const urlShortenerNodes: Node[] = [
  {
    id: "client",
    type: "module",
    position: { x: 40, y: 240 },
    data: {
      label: "Client",
      responsibility: "Browser or app that shortens and resolves URLs.",
      plugs: [plug("client-out", "shorten / resolve", "right", "required", "defined")],
    },
  },
  {
    id: "api",
    type: "module",
    position: { x: 480, y: 230 },
    data: {
      label: "API / Load Balancer",
      responsibility: "Terminates HTTP, routes, and rate-limits requests.",
      kind: "gateway",
      plugs: [
        plug(
          "api-rest",
          "REST /api/v1",
          "left",
          "provided",
          "defined",
          c(
            "POST /api/v1/urls { url }\nGET /{code}",
            "201 { code, shortUrl }\n302 redirect to longUrl",
            "400 invalid url, 404 unknown code, 429 rate limited",
            "A code is unique and resolves to one URL forever.",
          ),
          0.5,
          "http",
        ),
        plug("api-out", "calls service", "right", "required", "defined"),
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
      kind: "service",
      plugs: [
        plug(
          "svc-rpc",
          "ShortenRPC",
          "left",
          "provided",
          "draft",
          c("Shorten(url)\nResolve(code)", "code / longUrl", "", ""),
          0.5,
          "rpc",
        ),
        plug("svc-cache", "cache", "right", "required", "defined", c(), 0.32),
        plug("svc-db", "store", "right", "required", "defined", c(), 0.72),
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
      kind: "store",
      plugs: [
        plug(
          "cache-kv",
          "KV get/set",
          "left",
          "provided",
          "defined",
          c(
            "GET code\nSET code -> url, ttl",
            "longUrl | miss",
            "miss falls through to the database",
            "Read-through. Entries expire on a bounded TTL.",
          ),
        ),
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
      kind: "store",
      plugs: [
        plug(
          "db-kv",
          "KV store",
          "left",
          "provided",
          "defined",
          c(
            "PUT code -> url\nGET code",
            "url",
            "404 unknown code",
            "Write-once mapping. A code is never reassigned.",
          ),
        ),
      ],
    },
  },
];

const urlShortenerEdges: Edge[] = [
  edge("e-client-api", "client", "client-out", "api", "api-rest"),
  edge("e-api-svc", "api", "api-out", "svc", "svc-rpc"),
  edge("e-svc-cache", "svc", "svc-cache", "cache", "cache-kv"),
  edge("e-svc-db", "svc", "svc-db", "db", "db-kv"),
];

const serviceInternalNodes: Node[] = [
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
        plug(
          "cg-generate",
          "Generate",
          "left",
          "provided",
          "defined",
          c("Shorten(url)\nResolve(code)", "code / longUrl", "invalid url", "Ids are stable."),
        ),
        plug("cg-persist", "persist", "right", "required", "defined"),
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
        plug(
          "sa-persist",
          "Persist",
          "left",
          "provided",
          "defined",
          c("Put(code, url)\nGet(code)", "url", "404 unknown code", "Write-once mapping."),
        ),
      ],
    },
  },
  {
    id: "bnd-store",
    type: "boundary",
    draggable: false,
    position: { x: 1180, y: 410 },
    data: { name: "store", kind: "exit" },
  },
];

const serviceInternalEdges: Edge[] = [
  edge("ie-rpc-cg", "bnd-rpc", "bnd-rpc-h", "codegen", "cg-generate"),
  edge("ie-cg-persist", "codegen", "cg-persist", "storeadp", "sa-persist"),
  edge("ie-st-store", "storeadp", "sa-persist", "bnd-store", "bnd-store-h"),
];

const expenseNodes: Node[] = [
  {
    id: "expense-client",
    type: "module",
    position: { x: 0, y: 300 },
    data: {
      label: "Client Apps",
      responsibility: "Chat interface and dashboard for expenses and insights.",
      kind: "client",
      plugs: [plug("expense-client-api", "HTTP + SSE", "right", "required", "defined")],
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
        plug("gateway-public", "Public API", "left", "provided", "defined", c(), 0.5, "http"),
        plug("gateway-files", "file APIs", "right", "required", "defined", c(), 0.35),
        plug("gateway-insights", "chat + insights", "right", "required", "defined", c(), 0.65),
      ],
    },
  },
  {
    id: "expense-service",
    type: "module",
    position: { x: 920, y: 320 },
    data: {
      label: "Expense + File Service",
      responsibility: "Owns uploads, processing status, and expense events.",
      kind: "service",
      plugs: [
        plug(
          "expense-api",
          "Expense API",
          "left",
          "provided",
          "defined",
          c("Create upload, confirm object, list expenses", "expense record", "422 invalid file"),
          0.5,
          "http",
        ),
        plug("expense-etl", "processing event", "right", "required", "draft", c(), 0.5, "event"),
      ],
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
        plug("etl-events", "work queue", "left", "provided", "draft", c(), 0.5, "event"),
        plug("etl-insights", "structured data", "right", "required", "defined"),
      ],
    },
  },
  {
    id: "insights-service",
    type: "module",
    position: { x: 500, y: 640 },
    data: {
      label: "Insights Service",
      responsibility: "Answers questions and serves dashboards from prepared facts.",
      kind: "service",
      plugs: [
        plug("insights-api", "Insights API", "left", "provided", "defined", c(), 0.5, "http"),
        plug("insights-data", "prepared facts", "right", "provided", "defined"),
      ],
    },
  },
];

const expenseEdges: Edge[] = [
  edge("expense-client-gateway", "expense-client", "expense-client-api", "expense-gateway", "gateway-public"),
  edge("gateway-files", "expense-gateway", "gateway-files", "expense-service", "expense-api"),
  edge("expense-etl", "expense-service", "expense-etl", "etl-pipeline", "etl-events"),
  edge("etl-insights", "etl-pipeline", "etl-insights", "insights-service", "insights-data"),
  edge("gateway-insights", "expense-gateway", "gateway-insights", "insights-service", "insights-api"),
];

export const savedDesigns: SavedDesign[] = [
  {
    id: "url-shortener",
    name: "URL shortener",
    boards: {
      "": { nodes: urlShortenerNodes, edges: urlShortenerEdges },
      svc: { nodes: serviceInternalNodes, edges: serviceInternalEdges },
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

export const initialDesignBoards: Record<string, Record<string, Board>> = Object.fromEntries(
  savedDesigns.map((design) => [design.id, design.boards]),
) as Record<string, Record<string, Board>>;

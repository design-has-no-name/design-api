import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  useReactFlow,
  ViewportPortal,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import "./App.css";
import { getHelperLines, type DistanceBadge } from "./alignment";
import {
  boardIdFromPath,
  childPathKey,
  createBackendDesign,
  designExportUrl,
  fetchDesigns,
  moduleData,
  savedDesignFromBackend,
  toCanvasGraph,
  updateBackendDesign,
} from "./canvasApi";
import { BoardContext, type BoardActions } from "./boardContext";
import { HelperLines } from "./HelperLines";
import { labelForNode, nodeTypes } from "./canvasNodes";
import { CommandPalette, InterfacePresetMenu, StrictPanel, type Command } from "./panels";
import { reviewDesign } from "./review";
import {
  initialDesignBoards,
  interfaceTemplates,
  savedDesigns,
  withEvenSideOffsets,
} from "./initialDesigns";
import type {
  ArtifactKind,
  ArtifactTargetType,
  Board,
  BoundedContextData,
  InterfaceTemplate,
  ModuleData,
  Plug,
  SavedDesign,
} from "./canvasTypes";

// --- Workspace --------------------------------------------------------------

let idSeq = 100;

export function Workspace() {
  const [designId, setDesignId] = useState(savedDesigns[0].id);
  const [designBoards, setDesignBoards] =
    useState<Record<string, Record<string, Board>>>(initialDesignBoards);
  const [remoteDesigns, setRemoteDesigns] = useState<SavedDesign[]>([]);
  const [persistedDesignIds, setPersistedDesignIds] = useState<Record<string, string>>({});
  const [syncStatus, setSyncStatus] = useState("Backend: not synced yet");
  const [path, setPath] = useState<string[]>([]);
  const [pathLabels, setPathLabels] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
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
  const selectedNode = selectedNodeId ? nodes.find((node) => node.id === selectedNodeId) : undefined;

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
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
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

  const createBoundedContext = useCallback(() => {
    const selectedModules = nodes.filter(
      (node) => selectedNodeIds.includes(node.id) && node.type === "module",
    );
    if (selectedModules.length < 2) {
      setSyncStatus("Context: select at least two nearby modules");
      return;
    }
    const rects = selectedModules.map((node) => {
      const width = node.measured?.width ?? (typeof node.width === "number" ? node.width : 224);
      const height = node.measured?.height ?? (typeof node.height === "number" ? node.height : 120);
      return {
        node,
        left: node.position.x,
        top: node.position.y,
        right: node.position.x + width,
        bottom: node.position.y + height,
      };
    });
    const left = Math.min(...rects.map((rect) => rect.left));
    const top = Math.min(...rects.map((rect) => rect.top));
    const right = Math.max(...rects.map((rect) => rect.right));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    if (right - left > 980 || bottom - top > 680) {
      setSyncStatus("Context: selected modules are too far apart");
      return;
    }

    const id = `ctx-${idSeq++}`;
    const nestedPath = childPathKey(pathKey, id);
    const childIds = selectedModules.map((node) => node.id);
    const contextNode: Node<BoundedContextData> = {
      id,
      type: "context",
      position: { x: left - 48, y: top - 56 },
      width: right - left + 96,
      height: bottom - top + 112,
      zIndex: -1,
      data: {
        label: "Bounded context",
        summary: "Groups nearby modules behind one zoomable context.",
        opacity: 0.22,
        collapsed: true,
        childIds,
        nestedBoardId: boardIdFromPath(nestedPath),
      },
    };
    const childSet = new Set(childIds);
    const internalNodes = selectedModules.map((node) => ({
      ...node,
      selected: false,
      position: { x: node.position.x - left + 80, y: node.position.y - top + 80 },
    }));
    const internalEdges = edges.filter((edgeItem) => childSet.has(edgeItem.source) && childSet.has(edgeItem.target));

    setDesignBoards((allBoards) => {
      const design = allBoards[designId] ?? currentDesign.boards;
      const board = design[pathKey] ?? { nodes: [], edges: [], mode: current.mode ?? "architecture" };
      return {
        ...allBoards,
        [designId]: {
          ...design,
          [pathKey]: { ...board, nodes: [contextNode, ...board.nodes] },
          [nestedPath]: {
            mode: board.mode ?? "architecture",
            nodes: internalNodes,
            edges: internalEdges,
          },
        },
      };
    });
    setSelectedNodeIds([id]);
    setSelectedNodeId(id);
    setSyncStatus("Context: created zoomable bounded context");
  }, [current.mode, currentDesign.boards, designId, edges, nodes, pathKey, selectedNodeIds]);

  const drawBoundedContext = useCallback(() => {
    const id = `ctx-${idSeq++}`;
    const nestedPath = childPathKey(pathKey, id);
    const position = screenToFlowPosition({
      x: window.innerWidth * 0.48,
      y: window.innerHeight * 0.42,
    });
    const contextNode: Node<BoundedContextData> = {
      id,
      type: "context",
      position,
      width: 380,
      height: 230,
      zIndex: -1,
      data: {
        label: "New bounded context",
        summary: "Drawn region for a zoomable level of the design.",
        opacity: 0.18,
        collapsed: true,
        childIds: [],
        nestedBoardId: boardIdFromPath(nestedPath),
      },
    };
    setDesignBoards((allBoards) => {
      const design = allBoards[designId] ?? currentDesign.boards;
      const board = design[pathKey] ?? { nodes: [], edges: [], mode: current.mode ?? "architecture" };
      return {
        ...allBoards,
        [designId]: {
          ...design,
          [pathKey]: { ...board, nodes: [contextNode, ...board.nodes] },
          [nestedPath]: { mode: board.mode ?? "architecture", nodes: [], edges: [] },
        },
      };
    });
    setSelectedNodeId(id);
    setSelectedNodeIds([id]);
    setSyncStatus("Context: drawn as a zoomable region");
  }, [current.mode, currentDesign.boards, designId, pathKey, screenToFlowPosition]);

  const addArtifact = useCallback(
    (kind: ArtifactKind) => {
      const url = window.prompt(kind === "image" ? "Image URL or data URL" : "Artifact URL");
      if (url === null) return;
      const label = window.prompt("Artifact label") ?? (kind === "image" ? "Design image" : "Design link");
      const description = window.prompt("Short description") ?? "";
      const selected = selectedNodeId ? nodes.find((node) => node.id === selectedNodeId) : undefined;
      const targetType: ArtifactTargetType =
        expandedPlugId !== null
          ? "interface"
          : selected?.type === "context"
            ? "bounded_context"
            : selected?.type === "artifact"
              ? "artifact"
              : selected?.type === "module"
                ? "module"
                : "board";
      const targetId = expandedPlugId ?? selected?.id ?? boardIdFromPath(pathKey);
      const id = `artifact-${idSeq++}`;
      const position = screenToFlowPosition({
        x: window.innerWidth * 0.54,
        y: window.innerHeight * 0.48,
      });
      setNodes((currentNodes) =>
        currentNodes.concat({
          id,
          type: "artifact",
          position,
          data: { label, kind, targetType, targetId, url, description },
        }),
      );
      setSelectedNodeId(id);
      setSelectedNodeIds([id]);
      setSyncStatus(`Artifact: attached to ${targetType}`);
    },
    [expandedPlugId, nodes, pathKey, screenToFlowPosition, selectedNodeId],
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
          interfaceKind: template.interfaceKind,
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

  const openContractExport = useCallback(
    (format: "openapi" | "postman" | "mock-kit") => {
      const backendId = persistedDesignIds[designId] ?? currentDesign.backendId;
      if (!backendId) {
        setSyncStatus("Export: save the design first");
        return;
      }
      window.open(designExportUrl(backendId, format), "_blank", "noopener,noreferrer");
    },
    [currentDesign.backendId, designId, persistedDesignIds],
  );

  const commands: Command[] = useMemo(
    () => [
      { id: "add", label: "Add module", run: () => addModule() },
      { id: "add-interface", label: "Add interface to selected module", run: openInterfaceMenu },
      { id: "draw-context", label: "Draw bounded context", run: drawBoundedContext },
      { id: "group-context", label: "Group selection into context", run: createBoundedContext },
      { id: "add-artifact", label: "Add link artifact", run: () => addArtifact("link") },
      { id: "strict", label: "Toggle strict review", run: () => setStrict((s) => !s) },
      { id: "fit", label: "Fit to screen", run: () => fitView({ padding: 0.18 }) },
      { id: "export", label: "Export to Mermaid (copy)", run: exportMermaid },
      { id: "save", label: "Save design to backend", run: () => void saveDesign() },
      { id: "openapi", label: "Open OpenAPI export", run: () => openContractExport("openapi") },
      { id: "postman", label: "Open Postman export", run: () => openContractExport("postman") },
      { id: "mock-kit", label: "Open mock kit export", run: () => openContractExport("mock-kit") },
    ],
    [
      addModule,
      openInterfaceMenu,
      drawBoundedContext,
      createBoundedContext,
      addArtifact,
      fitView,
      exportMermaid,
      saveDesign,
      openContractExport,
    ],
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
      if (e.key.toLowerCase() === "c") createBoundedContext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addModule, createBoundedContext, openInterfaceMenu]);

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
                <button type="button" onClick={drawBoundedContext}>
                  + Context
                </button>
                <button type="button" onClick={createBoundedContext} disabled={selectedNodeIds.length < 2}>
                  Group selection <kbd>C</kbd>
                </button>
                <div className="interface-action">
                  <button type="button" onClick={openInterfaceMenu} disabled={!selectedModuleId}>
                    + Interface <kbd>I</kbd>
                  </button>
                  {toolboxOpen && interfaceMenuOpen && selectedModuleId && (
                    <InterfacePresetMenu
                      templates={interfaceTemplates}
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
                <button type="button" onClick={() => openContractExport("openapi")}>
                  OpenAPI export
                </button>
                <button type="button" onClick={() => openContractExport("postman")}>
                  Postman export
                </button>
                <button type="button" onClick={() => openContractExport("mock-kit")}>
                  Mock kit
                </button>
                <button type="button" onClick={() => addArtifact("link")}>
                  + Link artifact
                </button>
                <button type="button" onClick={() => addArtifact("image")}>
                  + Image artifact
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
                <span>
                  {selectedNodeIds.length > 1
                    ? `${selectedNodeIds.length} boxes selected`
                    : selectedNode
                      ? `${labelForNode(selectedNode)} selected`
                      : "Select a module to add an interface or attach artifacts"}
                </span>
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
              setSelectedNodeId(node.id);
              setSelectedModuleId(node.type === "module" ? node.id : null);
              setInterfaceMenuOpen(false);
            }}
            onPaneClick={() => {
              setExpandedPlugId(null);
              setSelectedNodeId(null);
              setSelectedNodeIds([]);
              setSelectedModuleId(null);
              setInterfaceMenuOpen(false);
            }}
            onSelectionChange={({ nodes: selectedNodes }) => {
              setSelectedNodeIds(selectedNodes.map((node) => node.id));
              setSelectedNodeId(selectedNodes.at(-1)?.id ?? null);
              setSelectedModuleId(
                selectedNodes.find((node) => node.type === "module")?.id ?? null,
              );
            }}
            onNodeDoubleClick={(_, node) => {
              if (drillable.has(node.id)) enterModule(node.id, labelForNode(node));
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
                  templates={interfaceTemplates}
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

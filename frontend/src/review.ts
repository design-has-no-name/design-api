import type { Edge, Node } from "@xyflow/react";

import { moduleData } from "./canvasApi";
import type { Plug } from "./canvasTypes";

export type Severity = "hard" | "soft";
export type Finding = { id: string; severity: Severity; targetId: string; title: string; why: string };
export type ReviewResult = { findings: Finding[]; graphOk: boolean; leakClean: boolean };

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

export function reviewDesign(nodes: Node[], edges: Edge[], level: number): ReviewResult {
  const findings: Finding[] = [];
  const mods = nodes.filter((n) => n.type === "module");
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const plugIndex = new Map<string, { plug: Plug; moduleId: string }>();
  for (const n of mods) {
    for (const p of moduleData(n).plugs) plugIndex.set(p.id, { plug: p, moduleId: n.id });
  }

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
      why: `${cycle
        .map((id) => (byId.get(id)?.data as { label?: string } | undefined)?.label ?? id)
        .join(" -> ")} form a cycle. ENGINEERING.md §2: dependencies point one way.`,
    });
  }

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

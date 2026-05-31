// Figma/Photoshop-style alignment guides for React Flow.
// While a node is dragged we compare its edges and centers to every other
// node. When one lines up within a threshold we snap to it and report the
// guide line to draw, plus the gap distance to the aligned neighbour.

import type { Node } from "@xyflow/react";

type Rect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
};

export type DistanceBadge = { x: number; y: number; value: number };

export type HelperResult = {
  snapX?: number;
  snapY?: number;
  vertical?: number;
  horizontal?: number;
  badges: DistanceBadge[];
};

const sizeOf = (n: Node) => ({
  w: n.measured?.width ?? (typeof n.width === "number" ? n.width : 210),
  h: n.measured?.height ?? (typeof n.height === "number" ? n.height : 96),
});

const rectAt = (n: Node, pos: { x: number; y: number }): Rect => {
  const { w, h } = sizeOf(n);
  return {
    left: pos.x,
    right: pos.x + w,
    top: pos.y,
    bottom: pos.y + h,
    cx: pos.x + w / 2,
    cy: pos.y + h / 2,
    w,
    h,
  };
};

export function getHelperLines(
  dragged: Node,
  position: { x: number; y: number },
  nodes: Node[],
  threshold = 5,
): HelperResult {
  const d = rectAt(dragged, position);
  const result: HelperResult = { badges: [] };

  let bestV = threshold + 1;
  let bestH = threshold + 1;
  let vNode: Rect | null = null;
  let hNode: Rect | null = null;

  for (const other of nodes) {
    if (other.id === dragged.id || other.parentId) continue;
    const r = rectAt(other, other.position);

    // Vertical guides: align on the x axis (left / right / center / touching).
    const vChecks = [
      { diff: Math.abs(d.left - r.left), snap: r.left, line: r.left },
      { diff: Math.abs(d.right - r.right), snap: r.right - d.w, line: r.right },
      { diff: Math.abs(d.cx - r.cx), snap: r.cx - d.w / 2, line: r.cx },
      { diff: Math.abs(d.left - r.right), snap: r.right, line: r.right },
      { diff: Math.abs(d.right - r.left), snap: r.left - d.w, line: r.left },
    ];
    for (const c of vChecks) {
      if (c.diff < bestV) {
        bestV = c.diff;
        result.vertical = c.line;
        result.snapX = c.snap;
        vNode = r;
      }
    }

    // Horizontal guides: align on the y axis (top / bottom / center / touching).
    const hChecks = [
      { diff: Math.abs(d.top - r.top), snap: r.top, line: r.top },
      { diff: Math.abs(d.bottom - r.bottom), snap: r.bottom - d.h, line: r.bottom },
      { diff: Math.abs(d.cy - r.cy), snap: r.cy - d.h / 2, line: r.cy },
      { diff: Math.abs(d.top - r.bottom), snap: r.bottom, line: r.bottom },
      { diff: Math.abs(d.bottom - r.top), snap: r.top - d.h, line: r.top },
    ];
    for (const c of hChecks) {
      if (c.diff < bestH) {
        bestH = c.diff;
        result.horizontal = c.line;
        result.snapY = c.snap;
        hNode = r;
      }
    }
  }

  // Distance badge: gap to the neighbour we aligned with, on the cross axis.
  const sx = result.snapX ?? position.x;
  const sy = result.snapY ?? position.y;
  const self = rectAt(dragged, { x: sx, y: sy });

  if (vNode && result.vertical !== undefined) {
    const gap =
      self.top >= vNode.bottom
        ? self.top - vNode.bottom
        : vNode.top - self.bottom;
    if (gap > 1) {
      const midY =
        self.top >= vNode.bottom
          ? (vNode.bottom + self.top) / 2
          : (self.bottom + vNode.top) / 2;
      result.badges.push({ x: result.vertical, y: midY, value: Math.round(gap) });
    }
  }
  if (hNode && result.horizontal !== undefined) {
    const gap =
      self.left >= hNode.right
        ? self.left - hNode.right
        : hNode.left - self.right;
    if (gap > 1) {
      const midX =
        self.left >= hNode.right
          ? (hNode.right + self.left) / 2
          : (self.right + hNode.left) / 2;
      result.badges.push({ x: midX, y: result.horizontal, value: Math.round(gap) });
    }
  }

  return result;
}

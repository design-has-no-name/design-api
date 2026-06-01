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
  const neighbours: Rect[] = [];

  for (const other of nodes) {
    if (other.id === dragged.id || other.parentId) continue;
    const r = rectAt(other, other.position);
    neighbours.push(r);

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
      }
    }
  }

  // Distance badges: adjacent gaps in the aligned row/column while dragging.
  const sx = result.snapX ?? position.x;
  const sy = result.snapY ?? position.y;
  const self = rectAt(dragged, { x: sx, y: sy });

  if (result.vertical !== undefined) {
    const column = neighbours.filter((r) => overlaps(self.left, self.right, r.left, r.right));
    addVerticalGaps(result.badges, [self, ...column], result.vertical);
  }
  if (result.horizontal !== undefined) {
    const row = neighbours.filter((r) => overlaps(self.top, self.bottom, r.top, r.bottom));
    addHorizontalGaps(result.badges, [self, ...row], result.horizontal);
  }

  return result;
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  Math.max(aStart, bStart) <= Math.min(aEnd, bEnd);

function addVerticalGaps(badges: DistanceBadge[], rects: Rect[], x: number) {
  const sorted = [...rects].sort((a, b) => a.top - b.top);
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const top = sorted[i];
    const bottom = sorted[i + 1];
    const gap = bottom.top - top.bottom;
    if (gap > 1) badges.push({ x, y: (top.bottom + bottom.top) / 2, value: Math.round(gap) });
  }
}

function addHorizontalGaps(badges: DistanceBadge[], rects: Rect[], y: number) {
  const sorted = [...rects].sort((a, b) => a.left - b.left);
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const left = sorted[i];
    const right = sorted[i + 1];
    const gap = right.left - left.right;
    if (gap > 1) badges.push({ x: (left.right + right.left) / 2, y, value: Math.round(gap) });
  }
}

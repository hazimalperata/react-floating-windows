import type { Point, Rect, Size } from "../types";

/**
 * The top-left corner of step `index` of a staircase of `offset` pixels for a window of `size`.
 * The staircase starts over when it runs out of room, and a window with no room for one step
 * sits at the origin.
 */
export function cascadePosition(index: number, size: Size, bounds: Size, offset: number): Point {
  const room = Math.min(bounds.width - size.width, bounds.height - size.height);
  const steps = Math.floor(room / offset);
  // Without room for even one step the window would start outside the surface, so it sits at the origin.
  if (!Number.isFinite(steps) || !Number.isFinite(index) || offset <= 0 || steps < 1) {
    return { x: 0, y: 0 };
  }

  // Once the staircase runs out of room it starts over instead of leaving the surface.
  const step = (Math.max(0, Math.floor(index)) % steps) + 1;
  return { x: offset * step, y: offset * step };
}

/** Splits `total` into `count` equal cells with `gap` between them (not around the outside). */
function cells(count: number, total: number, wanted: number): { start: number; size: number }[] {
  // The widest gap that still leaves room for cells of size 0 inside `total`.
  const gap = count > 1 ? Math.min(wanted, total / (count - 1)) : wanted;
  const size = Math.max(0, (total - gap * (count - 1)) / count);
  return Array.from({ length: count }, (_, i) => ({
    start: Math.min(total, i * (size + gap)),
    size,
  }));
}

/**
 * A grid of `count` cells that fills `bounds`, row by row, with `gap` pixels between cells. A gap
 * that is not finite or is negative counts as 0, and a gap too wide for the surface counts as the
 * widest one that fits, which leaves cells of size 0 rather than negative ones or ones beyond the edge.
 */
export function tileRects(count: number, bounds: Size, gap = 0): Rect[] {
  if (count <= 0) return [];
  const spacing = Number.isFinite(gap) && gap > 0 ? gap : 0;
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const rects: Rect[] = [];

  cells(rows, bounds.height, spacing).forEach((row, r) => {
    // The last row may be short; its windows stretch to fill the width.
    const inRow = r === rows - 1 ? count - columns * (rows - 1) : columns;
    for (const cell of cells(inRow, bounds.width, spacing)) {
      rects.push({ x: cell.start, y: row.start, width: cell.size, height: row.size });
    }
  });
  return rects;
}

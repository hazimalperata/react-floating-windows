import type { Point, Rect, Size } from "../types";

export function cascadePosition(index: number, size: Size, bounds: Size, offset: number): Point {
  const roomX = bounds.width - size.width;
  const roomY = bounds.height - size.height;
  if (roomX < 0 || roomY < 0) return { x: 0, y: 0 };

  // Once the staircase runs out of room it starts over instead of leaving the surface.
  const steps = Math.max(1, Math.floor(Math.min(roomX / offset, roomY / offset)));
  const step = (index % steps) + 1;
  return { x: offset * step, y: offset * step };
}

/** Splits `total` into `count` equal cells with `gap` between them (not around the outside). */
function cells(count: number, total: number, gap: number): { start: number; size: number }[] {
  const size = (total - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ start: i * (size + gap), size }));
}

export function tileRects(count: number, bounds: Size, gap = 0): Rect[] {
  if (count <= 0) return [];
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const rects: Rect[] = [];

  cells(rows, bounds.height, gap).forEach((row, r) => {
    // The last row may be short; its windows stretch to fill the width.
    const inRow = r === rows - 1 ? count - columns * (rows - 1) : columns;
    for (const cell of cells(inRow, bounds.width, gap)) {
      rects.push({ x: cell.start, y: row.start, width: cell.size, height: row.size });
    }
  });
  return rects;
}

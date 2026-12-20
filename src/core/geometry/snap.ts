import type { Rect, ResizeDirection, Size, SnapOptions } from "../types";

/** What snapping lines up with: the surface, the other windows' rectangles, and the options. */
export type SnapContext = { bounds: Size; others: readonly Rect[]; options: SnapOptions };

/** One axis of a rectangle: the keys that hold its start and extent, and the directions that move each edge. */
type Axis = {
  start: "x" | "y";
  extent: "width" | "height";
  leading: readonly ResizeDirection[];
  trailing: readonly ResizeDirection[];
};

const X: Axis = {
  start: "x",
  extent: "width",
  leading: ["left", "top-left", "bottom-left"],
  trailing: ["right", "top-right", "bottom-right"],
};
const Y: Axis = {
  start: "y",
  extent: "height",
  leading: ["top", "top-left", "top-right"],
  trailing: ["bottom", "bottom-left", "bottom-right"],
};

const end = (rect: Rect, axis: Axis) => rect[axis.start] + rect[axis.extent];

/** Lines on `axis` that a moving edge may snap to. `cross` is the other axis. */
function snapLines(rect: Rect, axis: Axis, cross: Axis, ctx: SnapContext): number[] {
  const { options } = ctx;
  const lines: number[] = [];
  if (options.edges) lines.push(0, ctx.bounds[axis.extent]);
  if (options.windows) {
    for (const other of ctx.others) {
      // A window far away on the other axis would pull this one across the surface.
      const gap = Math.max(
        rect[cross.start] - end(other, cross),
        other[cross.start] - end(rect, cross),
      );
      if (gap <= options.threshold) lines.push(other[axis.start], end(other, axis));
    }
  }
  return lines;
}

/**
 * How far to shift so that one of `edges` lands on a line within the threshold, nearest first.
 * With nothing in range, the first edge goes to the grid instead.
 */
function snapDelta(edges: readonly number[], lines: readonly number[], options: SnapOptions) {
  let best: number | null = null;
  for (const edge of edges) {
    for (const line of lines) {
      const delta = line - edge;
      if (
        Math.abs(delta) <= options.threshold &&
        (best === null || Math.abs(delta) < Math.abs(best))
      ) {
        best = delta;
      }
    }
  }
  if (best !== null) return best;

  const [anchor] = edges;
  const { grid } = options;
  // NaN and Infinity would turn every edge into NaN, so only a usable spacing counts as a grid.
  if (anchor === undefined || grid === null || !(Number.isFinite(grid) && grid > 0)) return 0;
  const snapped = Math.round(anchor / grid) * grid;
  // A grid so small that the division overflows would send the edge to infinity. An edge that
  // is not finite to begin with stays NaN, which the caller's last check turns into a skipped frame.
  return Number.isFinite(anchor) && !Number.isFinite(snapped) ? 0 : snapped - anchor;
}

const AXES: readonly [Axis, Axis][] = [
  [X, Y],
  [Y, X],
];

/**
 * Shifts a moved rectangle, axis by axis, so that an edge lands on an edge of the surface or of
 * another window when one is within the threshold (the nearest wins), and otherwise on the grid
 * if there is one. Its size never changes. Inputs must be finite.
 */
export function snapMove(rect: Rect, ctx: SnapContext): Rect {
  const snapped = { ...rect };
  for (const [axis, cross] of AXES) {
    const delta = snapDelta(
      [rect[axis.start], end(rect, axis)],
      snapLines(rect, axis, cross, ctx),
      ctx.options,
    );
    snapped[axis.start] = rect[axis.start] + delta;
  }
  return snapped;
}

/**
 * Moves the dragged edges of a resized rectangle onto the bounds, other windows or the grid,
 * when one is within the threshold. The result may break size limits; callers pass it through
 * the resize again so that the limits win.
 */
export function snapResize(rect: Rect, direction: ResizeDirection, ctx: SnapContext): Rect {
  const snapped = { ...rect };
  for (const [axis, cross] of AXES) {
    const leading = axis.leading.includes(direction);
    // An axis the direction does not move has nothing to snap.
    if (!leading && !axis.trailing.includes(direction)) continue;
    const lines = snapLines(rect, axis, cross, ctx);
    const start = rect[axis.start];
    const finish = end(rect, axis);
    if (leading) {
      const next = start + snapDelta([start], lines, ctx.options);
      // A snap onto or past the fixed edge would make the caller move that edge to recover.
      if (next < finish) {
        snapped[axis.start] = next;
        snapped[axis.extent] = finish - next;
      }
    } else {
      const next = finish + snapDelta([finish], lines, ctx.options);
      if (next > start) snapped[axis.extent] = next - start;
    }
  }
  return snapped;
}

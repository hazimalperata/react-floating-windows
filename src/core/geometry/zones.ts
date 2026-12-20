import {
  DEFAULT_MIN_SIZE,
  type DropTarget,
  type Point,
  type Rect,
  type ResizeDirection,
  type Size,
  type SizeLimits,
  type SnapZone,
  type ZoneSplit,
} from "../types";
import type { Range } from "./clamp";

/**
 * The drop target under the pointer: a half at the left or right edge, a quarter near a corner
 * of those edges, maximize at the top edge, `null` elsewhere or before the surface is measured.
 * The edges are `threshold` pixels wide; the corners take the outer quarters of the height.
 */
export function dropTargetAt(pointer: Point, bounds: Size, threshold: number): DropTarget | null {
  if (bounds.width <= 0 || bounds.height <= 0) return null;

  const side =
    pointer.x <= threshold ? "left" : pointer.x >= bounds.width - threshold ? "right" : null;
  if (side !== null) {
    if (pointer.y < bounds.height * 0.25) return `top-${side}`;
    if (pointer.y > bounds.height * 0.75) return `bottom-${side}`;
    return side;
  }
  return pointer.y <= threshold ? "maximize" : null;
}

/**
 * The pixel position of a line at `fraction` of `length`. A fraction made from a whole position
 * (460 / 800) can multiply back to a hair under it (459.99999999999994), so a tiny epsilon is
 * added before rounding down; a true half pixel still goes down, which leaves the odd pixel to
 * the right and bottom parts.
 */
function linePosition(length: number, fraction: number): number {
  return Math.floor(length * fraction + 1e-6);
}

/**
 * The rectangle of a zone on a surface of `bounds`, cut at the lines of `split`. The right and
 * bottom parts take the odd pixel, so two zones that meet at a line never leave a gap.
 */
export function zoneRect(zone: SnapZone, bounds: Size, split: ZoneSplit): Rect {
  const left = linePosition(bounds.width, split.x);
  const isRight = zone.endsWith("right");
  const x = isRight ? left : 0;
  const width = isRight ? bounds.width - left : left;

  if (zone === "left" || zone === "right") return { x, y: 0, width, height: bounds.height };
  const top = linePosition(bounds.height, split[isRight ? "yRight" : "yLeft"]);
  const isBottom = zone.startsWith("bottom");
  return {
    x,
    y: isBottom ? top : 0,
    width,
    height: isBottom ? bounds.height - top : top,
  };
}

/** A line between zones: `x` is the vertical one, the others cut one side in two. */
export type ZoneLine = keyof ZoneSplit;

/** A shown snapped window, which keeps the lines it touches from moving past its limits. */
export type ZoneHolder = { id: string; zone: SnapZone; limits: SizeLimits };

/** The lines a zone touches. */
export function zoneLines(zone: SnapZone): readonly ZoneLine[] {
  if (zone === "left" || zone === "right") return ["x"];
  return ["x", zone.endsWith("right") ? "yRight" : "yLeft"];
}

/** Whether a holder sits before the line (left of `x`, above a horizontal line) or after it. */
function isBefore(zone: SnapZone, line: ZoneLine): boolean {
  return line === "x" ? zone.endsWith("left") : zone.startsWith("top");
}

/**
 * The pixel positions a line may take on its axis: the intersection of what the limits of the
 * windows on both sides allow, or `null` while the surface is not measured or the limits leave no
 * room. A side without a window counts as one with the default minimum. The range always holds
 * the line's current position, so a line that snapping left outside it can only move towards it.
 */
export function lineRange(
  line: ZoneLine,
  bounds: Size,
  split: ZoneSplit,
  holders: readonly ZoneHolder[],
): Range | null {
  if (bounds.width <= 0 || bounds.height <= 0) return null;
  const axis = line === "x" ? "width" : "height";
  const length = bounds[axis];
  let lo = -Infinity;
  let hi = Infinity;
  const sides = { before: false, after: false };
  for (const { zone, limits } of holders) {
    if (!zoneLines(zone).includes(line)) continue;
    const min = limits.minSize[axis];
    const max = limits.maxSize[axis];
    if (isBefore(zone, line)) {
      sides.before = true;
      lo = Math.max(lo, min);
      hi = Math.min(hi, max);
    } else {
      sides.after = true;
      lo = Math.max(lo, length - max);
      hi = Math.min(hi, length - min);
    }
  }
  if (!sides.before) lo = Math.max(lo, DEFAULT_MIN_SIZE[axis]);
  if (!sides.after) hi = Math.min(hi, length - DEFAULT_MIN_SIZE[axis]);
  if (lo > hi) return null;
  const now = split[line] * length;
  return { lo: Math.min(lo, now), hi: Math.max(hi, now) };
}

/**
 * `split` with `line` at `fraction`, held inside the range the limits allow. The same object
 * comes back when nothing would change, also for a fraction that is not between 0 and 1.
 */
export function placeLine(
  split: ZoneSplit,
  line: ZoneLine,
  fraction: number,
  bounds: Size,
  holders: readonly ZoneHolder[],
): ZoneSplit {
  const range = lineRange(line, bounds, split, holders);
  if (range === null || !Number.isFinite(fraction) || fraction <= 0 || fraction >= 1) return split;
  const length = line === "x" ? bounds.width : bounds.height;
  const p = fraction * length;
  // An end the range was widened to is the line's own position; dividing it again could move the
  // line by a rounding error, so the line stays as it is.
  const now = split[line] * length;
  const end = (pixels: number) => (pixels === now ? split[line] : pixels / length);
  const value = p < range.lo ? end(range.lo) : p > range.hi ? end(range.hi) : fraction;
  if (!Number.isFinite(value) || value <= 0 || value >= 1 || value === split[line]) return split;
  return { ...split, [line]: value };
}

const LINKED: Partial<Record<SnapZone, Partial<Record<ResizeDirection, readonly ZoneLine[]>>>> = {
  left: { right: ["x"] },
  right: { left: ["x"] },
  "top-left": { right: ["x"], bottom: ["yLeft"], "bottom-right": ["x", "yLeft"] },
  "bottom-left": { right: ["x"], top: ["yLeft"], "top-right": ["x", "yLeft"] },
  "top-right": { left: ["x"], bottom: ["yRight"], "bottom-left": ["x", "yRight"] },
  "bottom-right": { left: ["x"], top: ["yRight"], "top-left": ["x", "yRight"] },
};

/**
 * The lines that resizing a window of `zone` at `direction` moves: the edges it shares with a
 * neighbour. `null` for an edge on the border of the surface, which only frees the window.
 */
export function linkedLines(zone: SnapZone, direction: ResizeDirection): ZoneLine[] | null {
  const lines = LINKED[zone]?.[direction];
  return lines === undefined ? null : [...lines];
}

/**
 * `from` with each of `lines` moved by the pointer's distance, held to the limits of the windows
 * at the line. A line within `threshold` pixels of the middle sticks to it, exactly.
 */
export function dragLines(
  from: ZoneSplit,
  lines: readonly ZoneLine[],
  delta: Point,
  bounds: Size,
  holders: readonly ZoneHolder[],
  threshold: number,
): ZoneSplit {
  let split = from;
  for (const line of lines) {
    const length = line === "x" ? bounds.width : bounds.height;
    let p = from[line] * length + (line === "x" ? delta.x : delta.y);
    if (Math.abs(p - length / 2) <= threshold) p = length / 2;
    split = placeLine(split, line, p / length, bounds, holders);
  }
  return split;
}

/**
 * The lines after resizing a snapped window of `zone` by `delta` from its far corner: the width
 * moves the vertical line towards the window's own side, the height moves its side's line. `null`
 * when the height changes on a half, which has no line there. The same object when nothing moves.
 */
export function resizeLines(
  split: ZoneSplit,
  zone: SnapZone,
  delta: Size,
  bounds: Size,
  holders: readonly ZoneHolder[],
): ZoneSplit | null {
  const half = zone === "left" || zone === "right";
  if (half && delta.height !== 0) return null;
  let next = split;
  if (delta.width !== 0) {
    const signed = zone.endsWith("left") ? delta.width : -delta.width;
    next = placeLine(next, "x", (next.x * bounds.width + signed) / bounds.width, bounds, holders);
  }
  if (delta.height !== 0) {
    const line = zone.endsWith("right") ? "yRight" : "yLeft";
    const signed = zone.startsWith("top") ? delta.height : -delta.height;
    next = placeLine(
      next,
      line,
      (next[line] * bounds.height + signed) / bounds.height,
      bounds,
      holders,
    );
  }
  return next;
}

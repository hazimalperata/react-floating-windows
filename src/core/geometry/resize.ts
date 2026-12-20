import type { Point, Rect, ResizeDirection, Size, SizeLimits } from "../types";
import { clampNumber, fitDriver, type Range } from "./clamp";

/** Which edge of an axis is being dragged: its start (left/top), its end, or neither. */
type Side = "start" | "end" | "none";

function horizontalSide(direction: ResizeDirection): Side {
  if (direction.includes("left")) return "start";
  return direction.includes("right") ? "end" : "none";
}

function verticalSide(direction: ResizeDirection): Side {
  if (direction.includes("top")) return "start";
  return direction.includes("bottom") ? "end" : "none";
}

/**
 * The sizes an axis may take. The anchored edge never moves, so a dragged start
 * edge can grow only until it reaches 0, and any other edge until the bounds end.
 * `minSize` wins over the bounds, and so does the current length: a window that already
 * sticks out must not shrink to the bounds the moment its edge is touched.
 */
function allowedRange(
  origin: number,
  length: number,
  side: Side,
  min: number,
  max: number,
  bound: number | undefined,
): Range {
  const edge = bound === undefined ? Infinity : side === "start" ? origin + length : bound - origin;
  const room = Math.max(edge, length);
  return { lo: min, hi: Math.max(Math.min(max, room), min) };
}

function drag(side: Side, delta: number): number {
  return side === "start" ? -delta : side === "end" ? delta : 0;
}

/**
 * The pointer delta that would have dragged the moving edges of `start` to where they are in
 * `rect`, so that a rectangle changed afterwards (by snapping) can go through `resizeRect` again.
 */
export function resizeDelta(start: Rect, direction: ResizeDirection, rect: Rect): Point {
  const along = (side: Side, from: number, to: number, fromLength: number, toLength: number) =>
    side === "start" ? to - from : side === "end" ? toLength - fromLength : 0;
  return {
    x: along(horizontalSide(direction), start.x, rect.x, start.width, rect.width),
    y: along(verticalSide(direction), start.y, rect.y, start.height, rect.height),
  };
}

/**
 * Resizes by dragging one edge or corner by `delta`; the opposite edge or corner stays put. The
 * result keeps the limits and, when `bounds` are given, does not grow past them. All inputs are
 * CSS pixels and must be finite.
 */
export function resizeRect(
  start: Rect,
  direction: ResizeDirection,
  delta: Point,
  limits: SizeLimits,
  bounds?: Size,
): Rect {
  const sideX = horizontalSide(direction);
  const sideY = verticalSide(direction);
  const rangeX = allowedRange(
    start.x,
    start.width,
    sideX,
    limits.minSize.width,
    limits.maxSize.width,
    bounds?.width,
  );
  const rangeY = allowedRange(
    start.y,
    start.height,
    sideY,
    limits.minSize.height,
    limits.maxSize.height,
    bounds?.height,
  );

  const wantedWidth = start.width + drag(sideX, delta.x);
  const wantedHeight = start.height + drag(sideY, delta.y);
  let width: number;
  let height: number;
  if (limits.aspectRatio === undefined) {
    // An axis whose edge is not dragged keeps its size, even if it starts outside the bounds.
    width = sideX === "none" ? start.width : clampNumber(wantedWidth, rangeX);
    height = sideY === "none" ? start.height : clampNumber(wantedHeight, rangeY);
  } else if (sideX === "none") {
    height = fitDriver(wantedHeight, rangeY, rangeX, limits.aspectRatio);
    width = height * limits.aspectRatio;
  } else {
    width = fitDriver(wantedWidth, rangeX, rangeY, 1 / limits.aspectRatio);
    height = width / limits.aspectRatio;
  }

  return {
    x: sideX === "start" ? start.x + start.width - width : start.x,
    y: sideY === "start" ? start.y + start.height - height : start.y,
    width,
    height,
  };
}

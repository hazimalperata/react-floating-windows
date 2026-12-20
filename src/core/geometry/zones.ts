import type { DropTarget, Point, Rect, Size, SnapZone } from "../types";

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

/** The rectangle of a zone on a surface of `bounds`; halves never leave a gap between them. */
export function zoneRect(zone: SnapZone, bounds: Size): Rect {
  // The right and bottom halves take the odd pixel so the two halves never leave a gap.
  const left = Math.floor(bounds.width / 2);
  const top = Math.floor(bounds.height / 2);
  const isRight = zone.endsWith("right");
  const x = isRight ? left : 0;
  const width = isRight ? bounds.width - left : left;

  if (zone === "left" || zone === "right") return { x, y: 0, width, height: bounds.height };
  const isBottom = zone.startsWith("bottom");
  return {
    x,
    y: isBottom ? top : 0,
    width,
    height: isBottom ? bounds.height - top : top,
  };
}

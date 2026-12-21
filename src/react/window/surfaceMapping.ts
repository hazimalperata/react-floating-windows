import type { Point } from "../../core";

export type SurfaceMapping = {
  /** Client pixels per surface pixel: an ancestor's `transform: scale()` makes it differ from 1. */
  scaleX: number;
  scaleY: number;
  /** A client point in the surface's own coordinates, scroll included. */
  toSurface: (clientX: number, clientY: number) => Point;
};

/**
 * Reads the surface's box once. Callers cache the result: measuring per pointer event would force
 * a layout each time.
 */
export function surfaceMapping(surface: HTMLElement): SurfaceMapping {
  const box = surface.getBoundingClientRect();
  const scaleX = surface.offsetWidth === 0 ? 1 : box.width / surface.offsetWidth;
  const scaleY = surface.offsetHeight === 0 ? 1 : box.height / surface.offsetHeight;
  const { clientLeft, clientTop, scrollLeft, scrollTop } = surface;
  return {
    scaleX,
    scaleY,
    toSurface: (clientX, clientY) => ({
      x: (clientX - box.left) / scaleX - clientLeft + scrollLeft,
      y: (clientY - box.top) / scaleY - clientTop + scrollTop,
    }),
  };
}

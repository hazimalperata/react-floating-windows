import { cascadePosition } from "./geometry/arrange";
import { clampRect } from "./geometry/clamp";
import { resolveLength, resolvePosition } from "./geometry/resolve";
import type { WindowConfig, WindowState } from "./manager-types";
import { type Fit, fitRect } from "./transitions";
import type { Rect, Size, SnapOptions } from "./types";

/** Whether the surface has been measured: until then nothing can be placed. */
export const measured = ({ width, height }: Size) =>
  Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;

export const finite = (...numbers: number[]) => numbers.every(Number.isFinite);

// A limit that holds NaN, a negative number or an impossible ratio would turn into NaN
// rectangles, so such a value is ignored and the previous one stays. `undefined` clears a limit.
// Limits come from callers that may not be typed, so every field is checked for being a number.
const isSize = (size: unknown): size is Size =>
  typeof size === "object" &&
  size !== null &&
  "width" in size &&
  "height" in size &&
  typeof size.width === "number" &&
  typeof size.height === "number";
export const validMin = (size: Size | undefined) =>
  size === undefined ||
  (isSize(size) && finite(size.width, size.height) && size.width >= 0 && size.height >= 0);
// Infinity is a legal maximum (no limit), NaN is not.
export const validMax = (size: Size | undefined) =>
  size === undefined ||
  (isSize(size) &&
    !Number.isNaN(size.width) &&
    !Number.isNaN(size.height) &&
    size.width >= 0 &&
    size.height >= 0);
export const validRatio = (ratio: number | undefined) =>
  ratio === undefined || (Number.isFinite(ratio) && ratio > 0);
export const copySize = (size: Size | undefined): Size | undefined =>
  size === undefined ? undefined : { width: size.width, height: size.height };

export const copySnap = (snap: WindowConfig["snap"]): Partial<SnapOptions> | false | undefined =>
  typeof snap === "object" && snap !== null ? { ...snap } : snap === false ? false : undefined;

/** What the store remembers about a window besides its state: how to place it and its limits. */
export type Meta = {
  size: WindowConfig["size"];
  position: WindowConfig["position"];
  minSize: Size | undefined;
  maxSize: Size | undefined;
  aspectRatio: number | undefined;
  /** Laid over the manager's snapping when a gesture starts; `undefined` inherits it as is. */
  snap: Partial<SnapOptions> | false | undefined;
  /** A remembered rectangle waiting for the first measurement; replaces size and position. */
  entryRect: Rect | null;
};

export function makeMeta(config: WindowConfig, entryRect: Rect | null): Meta {
  return {
    size: config.size,
    position: config.position,
    minSize: validMin(config.minSize) ? copySize(config.minSize) : undefined,
    maxSize: validMax(config.maxSize) ? copySize(config.maxSize) : undefined,
    aspectRatio: validRatio(config.aspectRatio) ? config.aspectRatio : undefined,
    snap: copySnap(config.snap),
    entryRect,
  };
}

/**
 * The first rectangle of a window: remembered, or resolved from its config. `nextCascade` is asked
 * for the staircase step only when the config gives no position.
 */
export function initialRect(
  win: WindowState,
  meta: Meta,
  fit: Fit,
  nextCascade: () => number,
  offset: number,
): Rect {
  if (meta.entryRect !== null) return fitRect({ ...win, rect: meta.entryRect }, fit);
  const { bounds } = fit;
  const wanted = {
    width: resolveLength(meta.size.width, bounds.width),
    height: resolveLength(meta.size.height, bounds.height),
  };
  // Limits first so that "center" and "50%" are resolved against the real size.
  const size = clampRect({ x: 0, y: 0, ...wanted }, bounds, "full", fit.limits);
  const point =
    meta.position === undefined
      ? cascadePosition(nextCascade(), size, bounds, offset)
      : {
          x: resolvePosition(meta.position.x, bounds.width, size.width),
          y: resolvePosition(meta.position.y, bounds.height, size.height),
        };
  return fitRect({ ...win, rect: { ...point, width: size.width, height: size.height } }, fit);
}

import {
  DEFAULT_GRAB_AREA,
  DEFAULT_MAX_SIZE,
  DEFAULT_MIN_SIZE,
  type KeepInBounds,
  type Rect,
  type Size,
  type SizeLimits,
} from "../types";

export type Range = { lo: number; hi: number };

export function clampNumber(value: number, { lo, hi }: Range): number {
  return Math.min(Math.max(value, lo), hi);
}

/**
 * Fits the dimension that drives an aspect ratio. The other dimension is
 * `driver * factor`, so its limits are converted into the driver's units first.
 */
export function fitDriver(value: number, driver: Range, other: Range, factor: number): number {
  const lo = Math.max(driver.lo, other.lo / factor);
  const hi = Math.min(driver.hi, other.hi / factor);
  // Where the two ranges do not overlap, the minimum wins.
  return clampNumber(value, { lo, hi: Math.max(lo, hi) });
}

const usableRatio = (ratio: unknown): ratio is number =>
  typeof ratio === "number" && Number.isFinite(ratio) && ratio > 0;

/**
 * Fills defaults. Where a minimum exceeds its maximum, the maximum is raised to match. An aspect
 * ratio that is not a finite number above 0 is dropped.
 */
export function normalizeLimits(limits: Partial<SizeLimits> = {}): SizeLimits {
  const minSize = limits.minSize ?? DEFAULT_MIN_SIZE;
  const maxSize = limits.maxSize ?? DEFAULT_MAX_SIZE;
  return {
    minSize: { ...minSize },
    maxSize: {
      width: Math.max(maxSize.width, minSize.width),
      height: Math.max(maxSize.height, minSize.height),
    },
    // A ratio of 0, a negative one or NaN would turn every fitted rectangle into NaN.
    ...(usableRatio(limits.aspectRatio) ? { aspectRatio: limits.aspectRatio } : {}),
  };
}

/**
 * Width drives; the height follows from the ratio and both ranges are respected. A `height` that
 * already matches the fitted width is kept as it is: dividing again can differ in the last bit
 * (132.6 / 1.3 is 101.99999999999999), and a fit must change nothing that already fits.
 */
function sizeForRatio(
  width: number,
  height: number,
  widthRange: Range,
  heightRange: Range,
  ratio: number,
): Size {
  const fitted = fitDriver(width, widthRange, heightRange, 1 / ratio);
  const exact = fitted / ratio;
  const keeps =
    fitted === width &&
    Number.isFinite(exact) &&
    Math.abs(height - exact) <= Math.abs(exact) * 1e-12;
  return { width: fitted, height: keeps ? height : exact };
}

/** A size within the limits; with an aspect ratio the width drives and both ranges are kept. */
export function clampSize(size: Size, limits: SizeLimits): Size {
  const widthRange = { lo: limits.minSize.width, hi: limits.maxSize.width };
  const heightRange = { lo: limits.minSize.height, hi: limits.maxSize.height };
  if (limits.aspectRatio !== undefined) {
    return sizeForRatio(size.width, size.height, widthRange, heightRange, limits.aspectRatio);
  }
  return {
    width: clampNumber(size.width, widthRange),
    height: clampNumber(size.height, heightRange),
  };
}

/** The window may be larger than the bounds; its position is then pinned to 0 (or `lo`). */
function place(position: number, lo: number, hi: number): number {
  return Math.min(Math.max(position, lo), Math.max(hi, lo));
}

/**
 * A rectangle within the limits and the surface. In `"full"` mode it lies entirely on the surface
 * (a window larger than the surface is pinned to the top-left corner); in `"titlebar"` mode only
 * a `grab`-sized part of its top edge must stay on it, and it never goes above the top. Before the surface is measured only
 * the limits apply. Inputs must be finite.
 */
export function clampRect(
  rect: Rect,
  bounds: Size,
  mode: KeepInBounds,
  limits: SizeLimits,
  grab: Size = DEFAULT_GRAB_AREA,
): Rect {
  const limited = clampSize(rect, limits);
  // Before the container is measured there is nothing to clamp against.
  if (bounds.width <= 0 || bounds.height <= 0) {
    return { x: rect.x, y: rect.y, ...limited };
  }

  if (mode === "full") {
    // The bounds act as a tighter maximum, but never below the minimum.
    const widthRange = {
      lo: limits.minSize.width,
      hi: Math.max(Math.min(limits.maxSize.width, bounds.width), limits.minSize.width),
    };
    const heightRange = {
      lo: limits.minSize.height,
      hi: Math.max(Math.min(limits.maxSize.height, bounds.height), limits.minSize.height),
    };
    // Shrinking each axis on its own would break a locked aspect ratio.
    const size =
      limits.aspectRatio === undefined
        ? {
            width: clampNumber(limited.width, widthRange),
            height: clampNumber(limited.height, heightRange),
          }
        : sizeForRatio(limited.width, limited.height, widthRange, heightRange, limits.aspectRatio);
    return {
      x: place(rect.x, 0, bounds.width - size.width),
      y: place(rect.y, 0, bounds.height - size.height),
      ...size,
    };
  }

  const grabWidth = Math.min(grab.width, limited.width);
  const grabHeight = Math.min(grab.height, limited.height);
  return {
    x: place(rect.x, grabWidth - limited.width, bounds.width - grabWidth),
    y: place(rect.y, 0, bounds.height - grabHeight),
    ...limited,
  };
}

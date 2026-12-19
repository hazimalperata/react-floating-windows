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

/** Fills defaults. Where a minimum exceeds its maximum, the maximum is raised to match. */
export function normalizeLimits(limits: Partial<SizeLimits> = {}): SizeLimits {
  const minSize = limits.minSize ?? DEFAULT_MIN_SIZE;
  const maxSize = limits.maxSize ?? DEFAULT_MAX_SIZE;
  return {
    minSize: { ...minSize },
    maxSize: {
      width: Math.max(maxSize.width, minSize.width),
      height: Math.max(maxSize.height, minSize.height),
    },
    ...(limits.aspectRatio === undefined ? {} : { aspectRatio: limits.aspectRatio }),
  };
}

export function clampSize(size: Size, limits: SizeLimits): Size {
  const widthRange = { lo: limits.minSize.width, hi: limits.maxSize.width };
  const heightRange = { lo: limits.minSize.height, hi: limits.maxSize.height };
  if (limits.aspectRatio !== undefined) {
    const width = fitDriver(size.width, widthRange, heightRange, 1 / limits.aspectRatio);
    return { width, height: width / limits.aspectRatio };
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
    const size = {
      width: Math.max(Math.min(limited.width, bounds.width), limits.minSize.width),
      height: Math.max(Math.min(limited.height, bounds.height), limits.minSize.height),
    };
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

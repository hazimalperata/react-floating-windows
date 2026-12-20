import { cascadePosition } from "./geometry/arrange";
import { clampRect } from "./geometry/clamp";
import { isLength, isPosition, resolveLength, resolvePosition } from "./geometry/resolve";
import type { WindowState } from "./manager-types";
import { type Fit, fitRect } from "./transitions";
import {
  DEFAULT_SIZE,
  type Length,
  type PositionValue,
  type Rect,
  type Size,
  type SnapOptions,
} from "./types";
import { isFiniteNumber, isObject } from "./validate";

/** Whether the surface has been measured: until then nothing can be placed. */
export const measured = ({ width, height }: Size) =>
  Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;

const MIN_RATIO = 1e-6;
const MAX_RATIO = 1e6;

/** The limits of one window; `undefined` means not set, and the built-in defaults apply. */
export type Limits = {
  minSize: Size | undefined;
  maxSize: Size | undefined;
  aspectRatio: number | undefined;
};

/** A window's own snapping, laid over the manager's when a gesture starts; `undefined` inherits. */
export type SnapOverride = Partial<SnapOptions> | false | undefined;

/** What the store remembers about a window besides its state: how to place it and its limits. */
export type Meta = Limits & {
  size: { width: Length; height: Length };
  position: { x: PositionValue; y: PositionValue } | undefined;
  snap: SnapOverride;
  /** A remembered rectangle waiting for the first measurement; replaces size and position. */
  entryRect: Rect | null;
};

/** A config after every field was checked: what `register` works with. */
export type ReadConfig = Omit<Meta, "entryRect"> & {
  id: string;
  title: string | undefined;
  open: boolean;
  alwaysOnTop: boolean;
};

const isString = (value: unknown): value is string => typeof value === "string";
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
// Outside this range a rectangle's other side overflows or vanishes, which no fit can recover from.
const isRatio = (value: unknown): value is number =>
  isFiniteNumber(value) && value >= MIN_RATIO && value <= MAX_RATIO;
const isMinSize = (value: unknown): value is Size =>
  isObject(value) &&
  isFiniteNumber(value.width) &&
  isFiniteNumber(value.height) &&
  value.width >= 0 &&
  value.height >= 0;
// Infinity is a legal maximum (no limit), NaN is not.
const isMaxSize = (value: unknown): value is Size =>
  isObject(value) &&
  typeof value.width === "number" &&
  typeof value.height === "number" &&
  value.width >= 0 &&
  value.height >= 0;
const isSnapOverride = (value: unknown): value is Partial<SnapOptions> | false =>
  value === false || (isObject(value) && !Array.isArray(value));

const same = <T>(value: T): T => value;
const copySize = (size: Size): Size => ({ width: size.width, height: size.height });
// Fields are checked when a gesture merges them with the manager's options.
const copySnap = (snap: Partial<SnapOptions> | false): SnapOverride =>
  snap === false ? false : { ...snap };

/**
 * The next value of a setting: `undefined` keeps `current`, `null` sets `cleared`, and a value
 * that `valid` rejects is ignored, so a bad patch can never leave a limit that yields NaN.
 */
function choose<T, C>(
  value: unknown,
  current: C,
  cleared: C,
  valid: (value: unknown) => value is T,
  copy: (value: T) => C,
): C {
  if (value === undefined) return current;
  if (value === null) return cleared;
  return valid(value) ? copy(value) : current;
}

export const nextTitle = (value: unknown, current: string | undefined) =>
  choose(value, current, undefined, isString, same);

export const nextPinned = (value: unknown, current: boolean) =>
  choose(value, current, false, isBoolean, same);

export const nextSnap = (value: unknown, current: SnapOverride) =>
  choose(value, current, undefined, isSnapOverride, copySnap);

export function nextLimits(patch: Record<string, unknown>, current: Limits): Limits {
  return {
    minSize: choose(patch.minSize, current.minSize, undefined, isMinSize, copySize),
    maxSize: choose(patch.maxSize, current.maxSize, undefined, isMaxSize, copySize),
    aspectRatio: choose(patch.aspectRatio, current.aspectRatio, undefined, isRatio, same),
  };
}

const sameSize = (a: Size | undefined, b: Size | undefined) =>
  a === b || (a?.width === b?.width && a?.height === b?.height);

export const sameLimits = (a: Limits, b: Limits) =>
  sameSize(a.minSize, b.minSize) &&
  sameSize(a.maxSize, b.maxSize) &&
  a.aspectRatio === b.aspectRatio;

const NO_LIMITS: Limits = { minSize: undefined, maxSize: undefined, aspectRatio: undefined };

/**
 * Checks a config from a caller that may not be typed. Only the id is required: everything else
 * that is missing or invalid falls back to its default, field by field.
 */
export function readConfig(config: unknown): ReadConfig {
  if (!isObject(config)) throw new TypeError("register() needs a config object.");
  const { id, size, position } = config;
  if (typeof id !== "string" || id === "") {
    throw new TypeError("register() needs a config whose id is a non-empty string.");
  }
  const given = isObject(size) ? size : {};
  return {
    id,
    title: nextTitle(config.title, undefined),
    open: config.open === true,
    alwaysOnTop: config.alwaysOnTop === true,
    size: {
      width: isLength(given.width) ? given.width : DEFAULT_SIZE.width,
      height: isLength(given.height) ? given.height : DEFAULT_SIZE.height,
    },
    position:
      isObject(position) && isPosition(position.x) && isPosition(position.y)
        ? { x: position.x, y: position.y }
        : undefined,
    ...nextLimits(config, NO_LIMITS),
    snap: nextSnap(config.snap, undefined),
  };
}

export function makeMeta(config: ReadConfig, entryRect: Rect | null): Meta {
  return {
    size: config.size,
    position: config.position,
    minSize: config.minSize,
    maxSize: config.maxSize,
    aspectRatio: config.aspectRatio,
    snap: config.snap,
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

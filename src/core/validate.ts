import {
  DEFAULT_CASCADE_OFFSET,
  DEFAULT_GRAB_AREA,
  DEFAULT_SNAP,
  type KeepInBounds,
  type Rect,
  type Size,
  type SnapOptions,
  type SnapZone,
  type ZoneSplit,
} from "./types";

// Everything a caller hands the store passes through here first. Callers may be untyped (plain
// JS, values parsed from storage, props that are `undefined` when unset), so nothing below trusts
// a declared type: a value that does not fit keeps the previous or default value instead.

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export const finite = (...numbers: number[]) => numbers.every(Number.isFinite);

/** A rectangle the store may draw and save: finite everywhere and not inside out. */
export function isSoundRect(rect: Rect): boolean {
  return finite(rect.x, rect.y, rect.width, rect.height) && rect.width >= 0 && rect.height >= 0;
}

/** A size given as an option: both sides finite and not negative. */
function readSize(value: unknown): Size | null {
  if (!isObject(value)) return null;
  const { width, height } = value;
  return isFiniteNumber(width) && isFiniteNumber(height) && width >= 0 && height >= 0
    ? { width, height }
    : null;
}

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

const ZONES: readonly unknown[] = [
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] satisfies SnapZone[];

export const isZone = (value: unknown): value is SnapZone => ZONES.includes(value);

/** Below this a grid is no grid: dividing a position by it overflows or loses all precision. */
const MIN_GRID = 1e-6;

/**
 * Lays `patch` over `base` key by key. `undefined` means "not given", so it keeps the base value;
 * an invalid value keeps it too, except the grid, where anything but a usable spacing means
 * "no grid". One function for the manager's options and a window's own, so both read alike.
 */
export function mergeSnap(base: SnapOptions, patch: unknown): SnapOptions {
  if (!isObject(patch)) return base;
  const next = { ...base };
  const { edges, grid, windows, zones, threshold, linkedResize } = patch;
  if (edges !== undefined) next.edges = isBoolean(edges) ? edges : base.edges;
  if (windows !== undefined) next.windows = isBoolean(windows) ? windows : base.windows;
  if (zones !== undefined) next.zones = isBoolean(zones) ? zones : base.zones;
  if (linkedResize !== undefined) {
    next.linkedResize = isBoolean(linkedResize) ? linkedResize : base.linkedResize;
  }
  if (grid !== undefined) next.grid = isFiniteNumber(grid) && grid >= MIN_GRID ? grid : null;
  if (threshold !== undefined) {
    next.threshold = isFiniteNumber(threshold) && threshold >= 0 ? threshold : base.threshold;
  }
  return next;
}

/** The manager's options as the store keeps them, every value valid. */
export type Settings = {
  keepInBounds: KeepInBounds;
  grabArea: Size;
  snap: SnapOptions;
  cascadeOffset: number;
};

export const DEFAULT_SETTINGS: Settings = {
  keepInBounds: "titlebar",
  grabArea: DEFAULT_GRAB_AREA,
  snap: DEFAULT_SNAP,
  cascadeOffset: DEFAULT_CASCADE_OFFSET,
};

/** Options from `createWindowManager` or `setOptions` over the current ones. */
export function readSettings(patch: unknown, base: Settings): Settings {
  if (!isObject(patch)) return base;
  const { keepInBounds, grabArea, snap, cascadeOffset } = patch;
  return {
    keepInBounds:
      keepInBounds === "full" || keepInBounds === "titlebar" ? keepInBounds : base.keepInBounds,
    grabArea: readSize(grabArea) ?? base.grabArea,
    snap: mergeSnap(base.snap, snap),
    cascadeOffset:
      isFiniteNumber(cascadeOffset) && cascadeOffset >= 0 ? cascadeOffset : base.cascadeOffset,
  };
}

/** Whether two settings hold the same values, so that an unchanged `setOptions` keeps its object. */
export function sameSettings(a: Settings, b: Settings): boolean {
  return (
    a.keepInBounds === b.keepInBounds &&
    a.cascadeOffset === b.cascadeOffset &&
    a.grabArea.width === b.grabArea.width &&
    a.grabArea.height === b.grabArea.height &&
    a.snap.edges === b.snap.edges &&
    a.snap.windows === b.snap.windows &&
    a.snap.zones === b.snap.zones &&
    a.snap.linkedResize === b.snap.linkedResize &&
    a.snap.grid === b.snap.grid &&
    a.snap.threshold === b.snap.threshold
  );
}

/** Layouts are matched by `===`, which NaN never passes, so only a finite version is kept. */
export const readLayoutVersion = (value: unknown): number => (isFiniteNumber(value) ? value : 1);

const isFraction = (value: unknown): value is number =>
  isFiniteNumber(value) && value > 0 && value < 1;

/** The lines of a zone split from outside, or `null`: all three must lie strictly inside the surface. */
export function readZoneSplit(value: unknown): ZoneSplit | null {
  if (!isObject(value)) return null;
  const { x, yLeft, yRight } = value;
  return isFraction(x) && isFraction(yLeft) && isFraction(yRight) ? { x, yLeft, yRight } : null;
}

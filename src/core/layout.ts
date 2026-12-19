import type { Layout, LayoutEntry, WindowConfig, WindowState } from "./manager-types";
import type { Rect, RestingStage, SnapZone, Stage } from "./types";

export type { Layout, LayoutEntry };

/** Shared by every unplaced window, so it must not be changeable. */
export const EMPTY_RECT: Rect = Object.freeze({ x: 0, y: 0, width: 0, height: 0 });

const STAGES: readonly Stage[] = ["normal", "minimized", "maximized", "snapped"];
const RESTING_STAGES: readonly RestingStage[] = ["normal", "maximized", "snapped"];
const ZONES: readonly SnapZone[] = [
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function parseRect(value: unknown): Rect | null {
  if (!isRecord(value)) return null;
  const { x, y, width, height } = value;
  if (!isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height)) return null;
  return width >= 0 && height >= 0 ? { x, y, width, height } : null;
}

function oneOf<T extends string>(options: readonly T[], value: unknown): T | null {
  return options.find((option) => option === value) ?? null;
}

/**
 * Checks one entry that came from outside (storage, a server) and returns a fresh copy with
 * only the known keys, or `null` if anything is off. Nothing of the input is kept.
 */
export function parseLayoutEntry(value: unknown): LayoutEntry | null {
  if (!isRecord(value) || typeof value.open !== "boolean") return null;
  const rect = parseRect(value.rect);
  const stage = oneOf(STAGES, value.stage);
  if (rect === null || stage === null) return null;

  const zone = value.zone === null ? null : oneOf(ZONES, value.zone);
  if (value.zone !== null && zone === null) return null;
  const restoreRect = value.restoreRect === null ? null : parseRect(value.restoreRect);
  if (value.restoreRect !== null && restoreRect === null) return null;
  const prevStage = value.prevStage === null ? null : oneOf(RESTING_STAGES, value.prevStage);
  if (value.prevStage !== null && prevStage === null) return null;

  // A snapped window without a zone could not be re-fitted when the bounds change.
  if ((stage === "snapped" || prevStage === "snapped") && zone === null) return null;
  return { open: value.open, rect, stage, zone, restoreRect, prevStage };
}

/** The valid entries of a layout, by id. A layout of another version or shape yields none. */
export function readLayout(layout: unknown, version: number): Map<string, LayoutEntry> {
  const entries = new Map<string, LayoutEntry>();
  if (!isRecord(layout) || layout.version !== version || !isPlainObject(layout.windows)) {
    return entries;
  }
  for (const [id, raw] of Object.entries(layout.windows)) {
    const entry = parseLayoutEntry(raw);
    if (entry !== null) entries.set(id, entry);
  }
  return entries;
}

/** A remembered rectangle is only usable once the window had really been placed. */
export function usableRect(entry: LayoutEntry | undefined): Rect | null {
  return entry !== undefined && entry.rect.width > 0 && entry.rect.height > 0 ? entry.rect : null;
}

/** What is remembered about a window that leaves the registry. */
export function entryFromWindow(win: WindowState, waitingRect: Rect | null): LayoutEntry {
  return {
    open: win.open,
    rect: win.placed ? win.rect : (waitingRect ?? EMPTY_RECT),
    stage: win.stage,
    zone: win.zone,
    restoreRect: win.restoreRect,
    prevStage: win.prevStage,
  };
}

/** A window as it is at registration, not yet placed: remembered fields win over the config. */
export function initialWindow(config: WindowConfig, entry: LayoutEntry | undefined): WindowState {
  return {
    id: config.id,
    title: config.title,
    open: entry?.open ?? config.open ?? false,
    placed: false,
    rect: EMPTY_RECT,
    stage: entry?.stage ?? "normal",
    zone: entry?.zone ?? null,
    restoreRect: entry?.restoreRect ?? null,
    prevStage: entry?.prevStage ?? null,
    alwaysOnTop: config.alwaysOnTop ?? false,
  };
}

import type { Layout, LayoutEntry, ManagerState, WindowConfig, WindowState } from "./manager-types";
import { getWindow } from "./transitions";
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

/**
 * A whole layout from outside, or `null`. Unlike the store's own lenient reading of its option,
 * one bad entry rejects everything: a layout someone saved is applied as it was or not at all.
 */
export function parseLayout(value: unknown, version: number): Layout | null {
  if (!isRecord(value) || value.version !== version || !isPlainObject(value.windows)) return null;
  if (!Array.isArray(value.order)) return null;

  const entries: [string, LayoutEntry][] = [];
  for (const [id, raw] of Object.entries(value.windows)) {
    const entry = parseLayoutEntry(raw);
    if (entry === null) return null;
    entries.push([id, entry]);
  }
  const order: string[] = [];
  for (const id of value.order as unknown[]) {
    if (typeof id !== "string") return null;
    if (entries.some(([known]) => known === id) && !order.includes(id)) order.push(id);
  }
  // `fromEntries` defines own properties, so an id such as "__proto__" stays plain data.
  return { version, windows: Object.fromEntries(entries), order };
}

/** The stacking order of a layout option, leniently: anything that is not a list of ids is empty. */
export function readOrder(layout: unknown, version: number): string[] {
  if (!isRecord(layout) || layout.version !== version || !Array.isArray(layout.order)) return [];
  return (layout.order as unknown[]).filter((id): id is string => typeof id === "string");
}

/** The fields of an entry that are plain state; the rectangle needs the surface and is fitted apart. */
export function entryPatch(entry: LayoutEntry): Partial<WindowState> {
  return {
    open: entry.open,
    stage: entry.stage,
    zone: entry.zone,
    restoreRect: entry.restoreRect,
    prevStage: entry.prevStage,
  };
}

const copyRect = (rect: Rect): Rect => ({
  x: rect.x,
  y: rect.y,
  width: rect.width,
  height: rect.height,
});

const copyEntry = (entry: LayoutEntry): LayoutEntry => ({
  ...entry,
  rect: copyRect(entry.rect),
  restoreRect: entry.restoreRect === null ? null : copyRect(entry.restoreRect),
});

/**
 * What to save. Windows that are registered but unmounted at this moment keep their entry, so
 * saving never loses a window's place; `waiting` gives the rectangle of a window not placed yet.
 */
export function buildLayout(
  state: ManagerState,
  pending: ReadonlyMap<string, LayoutEntry>,
  version: number,
  waiting: (id: string) => Rect | null,
): Layout {
  const entries: [string, LayoutEntry][] = [...pending].map(([id, entry]) => [
    id,
    copyEntry(entry),
  ]);
  for (const id of state.ids) {
    const win = getWindow(state, id);
    if (win !== undefined) entries.push([id, copyEntry(entryFromWindow(win, waiting(id)))]);
  }
  return {
    version,
    windows: Object.fromEntries(entries),
    order: state.order.filter((id) => getWindow(state, id)?.placed === true),
  };
}

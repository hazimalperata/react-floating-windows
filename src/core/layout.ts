import type { Layout, LayoutEntry, WindowManagerState, WindowState } from "./manager-types";
import type { ReadConfig } from "./meta";
import { type Fit, fitRect, getWindow, sameRect } from "./transitions";
import {
  DEFAULT_ZONE_SPLIT,
  type Rect,
  type RestingStage,
  type Stage,
  type ZoneSplit,
} from "./types";
import { isFiniteNumber, isObject, isZone, readZoneSplit } from "./validate";

export type { Layout, LayoutEntry };

/** Shared by every unplaced window, so it must not be changeable. */
export const EMPTY_RECT: Rect = Object.freeze({ x: 0, y: 0, width: 0, height: 0 });

const STAGES: readonly Stage[] = ["normal", "minimized", "maximized", "snapped"];
const RESTING_STAGES: readonly RestingStage[] = ["normal", "maximized", "snapped"];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isObject(value) || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function parseRect(value: unknown): Rect | null {
  if (!isObject(value)) return null;
  const { x, y, width, height } = value;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null;
  if (!isFiniteNumber(width) || !isFiniteNumber(height)) return null;
  return width >= 0 && height >= 0 ? { x, y, width, height } : null;
}

function oneOf<T extends string>(options: readonly T[], value: unknown): T | null {
  return options.find((option) => option === value) ?? null;
}

/**
 * Checks one entry that came from outside (storage, a server) and returns a fresh copy with
 * only the known keys, or `null` if a field is missing or of the wrong kind. Fields that only
 * matter for another stage are cleared rather than rejected, so that a hand-edited entry cannot
 * bring back a zone or a restore rectangle the window is not in. Nothing of the input is kept.
 */
export function parseLayoutEntry(value: unknown): LayoutEntry | null {
  if (!isObject(value) || typeof value.open !== "boolean") return null;
  const rect = parseRect(value.rect);
  const stage = oneOf(STAGES, value.stage);
  if (rect === null || stage === null) return null;

  const zone = value.zone === null ? null : isZone(value.zone) ? value.zone : undefined;
  const restoreRect = value.restoreRect === null ? null : parseRect(value.restoreRect);
  const prevStage = value.prevStage === null ? null : oneOf(RESTING_STAGES, value.prevStage);
  if (zone === undefined || (value.restoreRect !== null && restoreRect === null)) return null;
  if (value.prevStage !== null && prevStage === null) return null;

  // A minimized window returns to the stage it came from; every other stage is its own.
  const back = stage === "minimized" ? (prevStage ?? "normal") : null;
  const resting = back ?? stage;
  // A snapped window without a zone could not be re-fitted when the bounds change.
  if (resting === "snapped" && zone === null) return null;
  return {
    open: value.open,
    rect,
    stage,
    zone: resting === "snapped" ? zone : null,
    // The rectangle to come back to; without one, the entry's own, before the stage's fit replaces it.
    restoreRect: resting === "normal" ? null : (restoreRect ?? { ...rect }),
    prevStage: back,
  };
}

/** Positions in a stacking order, bottom first, for comparing two ids in constant time. */
export const rankOf = (order: readonly string[]): Map<string, number> =>
  new Map(order.map((id, i) => [id, i]));

/** What the layout option holds, read leniently: an invalid entry is dropped on its own. */
export type RememberedLayout = {
  entries: Map<string, LayoutEntry>;
  order: string[];
  activeId: string | null;
  zoneSplit: ZoneSplit;
};

/** The valid parts of a layout option. A layout of another version or shape yields nothing. */
export function readLayout(layout: unknown, version: number): RememberedLayout {
  const entries = new Map<string, LayoutEntry>();
  if (!isObject(layout) || layout.version !== version || !isPlainObject(layout.windows)) {
    return { entries, order: [], activeId: null, zoneSplit: { ...DEFAULT_ZONE_SPLIT } };
  }
  for (const [id, raw] of Object.entries(layout.windows)) {
    const entry = parseLayoutEntry(raw);
    if (entry !== null) entries.set(id, entry);
  }
  const listed: unknown[] = Array.isArray(layout.order) ? layout.order : [];
  const order = [...new Set(listed)].filter(
    (id): id is string => typeof id === "string" && entries.has(id),
  );
  const { activeId } = layout;
  return {
    entries,
    order,
    activeId: typeof activeId === "string" && entries.has(activeId) ? activeId : null,
    // Lenient like the entries: a split that does not read leaves the lines at the middle.
    zoneSplit: readZoneSplit(layout.zoneSplit) ?? { ...DEFAULT_ZONE_SPLIT },
  };
}

/**
 * A whole layout from outside, or `null`. Unlike the store's own lenient reading of its option,
 * one bad entry rejects everything: a layout someone saved is applied as it was or not at all.
 */
export function parseLayout(value: unknown, version: number): Layout | null {
  if (!isObject(value) || value.version !== version || !isPlainObject(value.windows)) return null;
  const { order: listed, activeId } = value;
  if (!Array.isArray(listed)) return null;
  if (activeId !== undefined && activeId !== null && typeof activeId !== "string") return null;
  // Absent means the middle; a split that is there and does not read rejects the layout.
  const zoneSplit =
    value.zoneSplit === undefined ? { ...DEFAULT_ZONE_SPLIT } : readZoneSplit(value.zoneSplit);
  if (zoneSplit === null) return null;

  const entries: [string, LayoutEntry][] = [];
  const known = new Set<string>();
  for (const [id, raw] of Object.entries(value.windows)) {
    const entry = parseLayoutEntry(raw);
    if (entry === null) return null;
    entries.push([id, entry]);
    known.add(id);
  }
  const order = new Set<string>();
  for (const id of listed as unknown[]) {
    if (typeof id !== "string") return null;
    if (known.has(id)) order.add(id);
  }
  return {
    version,
    // `fromEntries` defines own properties, so an id such as "__proto__" stays plain data.
    windows: Object.fromEntries(entries),
    order: [...order],
    activeId: typeof activeId === "string" && known.has(activeId) ? activeId : null,
    zoneSplit,
  };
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
export function initialWindow(config: ReadConfig, entry: LayoutEntry | undefined): WindowState {
  return {
    id: config.id,
    title: config.title,
    open: entry?.open ?? config.open,
    placed: false,
    rect: EMPTY_RECT,
    stage: entry?.stage ?? "normal",
    zone: entry?.zone ?? null,
    restoreRect: entry?.restoreRect ?? null,
    prevStage: entry?.prevStage ?? null,
    alwaysOnTop: config.alwaysOnTop,
  };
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

/**
 * What a saved entry changes on a window that is placed: its plain fields, and its rectangle
 * fitted to the surface. An entry that holds the stage and rectangle the window already has
 * leaves the rectangle alone: it was fitted once, fitting it again could drift by a fraction of
 * a pixel under an aspect ratio, and applying a layout just saved must change nothing.
 */
export function placedEntryPatch(
  win: WindowState,
  entry: LayoutEntry,
  fit: Fit,
): Partial<WindowState> {
  const fields = entryPatch(entry);
  const same = entry.stage === win.stage && entry.zone === win.zone;
  if (same && sameRect(entry.rect, win.rect)) return fields;
  const wanted = { ...win, ...fields, rect: usableRect(entry) ?? win.rect };
  return { ...fields, rect: fitRect(wanted, fit) };
}

/** The stacking order without windows that have not been placed yet. */
export const placedOrder = (state: WindowManagerState): string[] =>
  state.order.filter((id) => getWindow(state, id)?.placed === true);

/**
 * The stacking order to save, bottom first: the placed windows as they are stacked now, and every
 * remembered id just below the lowest of them that `rank` puts above it, or on top if none is.
 * Ids `rank` does not know go on top as well, which is where such a window lands when it registers.
 */
export function savedOrder(
  stacked: readonly string[],
  rank: ReadonlyMap<string, number>,
  remembered: Iterable<string>,
): string[] {
  const here = new Set(stacked);
  // Registered windows the remembered order knows, from the highest rank down.
  const anchors = stacked
    .flatMap((id, at) => {
      const r = rank.get(id);
      return r === undefined ? [] : [{ r, at }];
    })
    .sort((a, b) => b.r - a.r);
  const ranked: { id: string; r: number }[] = [];
  const unranked: string[] = [];
  for (const id of remembered) {
    if (here.has(id)) continue;
    const r = rank.get(id);
    if (r === undefined) unranked.push(id);
    else ranked.push({ id, r });
  }
  ranked.sort((a, b) => b.r - a.r);

  // One sweep from the top down finds, for each remembered id, the lowest window ranked above it.
  const below = new Map<number, string[]>();
  const top: string[] = [];
  let lowest = Infinity;
  let k = 0;
  for (const { id, r } of ranked) {
    for (let anchor = anchors[k]; anchor !== undefined && anchor.r > r; anchor = anchors[++k]) {
      lowest = Math.min(lowest, anchor.at);
    }
    const bucket = lowest === Infinity ? top : below.get(lowest);
    if (bucket === undefined) below.set(lowest, [id]);
    else bucket.push(id);
  }
  // Both lists were filled from the highest rank down; the result lists the lowest first.
  return [
    ...stacked.flatMap((id, at) => [...(below.get(at) ?? []).reverse(), id]),
    ...top.reverse(),
    ...unranked,
  ];
}

const copyRect = (rect: Rect): Rect => ({
  x: rect.x,
  y: rect.y,
  width: rect.width,
  height: rect.height,
});

const copyEntry = (entry: LayoutEntry, rect: Rect): LayoutEntry => ({
  ...entry,
  rect: copyRect(rect),
  restoreRect: entry.restoreRect === null ? null : copyRect(entry.restoreRect),
});

/**
 * What to save. Windows that are unmounted at this moment keep their entry and their place in the
 * stack, so saving never loses a window. A window that has never had a rectangle (registered
 * before the first measurement, without an entry) has nothing worth saving and is left out.
 */
export function buildLayout(
  state: WindowManagerState,
  pending: ReadonlyMap<string, LayoutEntry>,
  version: number,
  waiting: (id: string) => Rect | null,
  rank: ReadonlyMap<string, number>,
  pendingFocus: string | null,
): Layout {
  const entries: [string, LayoutEntry][] = [];
  for (const [id, entry] of pending) {
    const rect = usableRect(entry);
    if (rect !== null) entries.push([id, copyEntry(entry, rect)]);
  }
  const remembered = entries.map(([id]) => id);
  for (const id of state.ids) {
    const win = getWindow(state, id);
    const rect = win === undefined ? null : win.placed ? win.rect : waiting(id);
    if (win !== undefined && rect !== null) {
      entries.push([id, copyEntry(entryFromWindow(win, rect), rect)]);
    }
  }
  const windows = Object.fromEntries(entries);
  // With no registered window holding focus, the one a layout is still waiting to give it to is
  // the active one, so that saving and applying the result keeps the wish.
  const activeId = state.activeId ?? pendingFocus;
  return {
    version,
    windows,
    order: savedOrder(placedOrder(state), rank, remembered),
    activeId: activeId !== null && Object.hasOwn(windows, activeId) ? activeId : null,
    zoneSplit: {
      x: state.zoneSplit.x,
      yLeft: state.zoneSplit.yLeft,
      yRight: state.zoneSplit.yRight,
    },
  };
}

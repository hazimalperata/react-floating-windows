import { cascadePosition, tileRects } from "./geometry/arrange";
import { clampRect, normalizeLimits } from "./geometry/clamp";
import { type ZoneHolder, zoneLines, zoneRect } from "./geometry/zones";
import type { WindowManagerState, WindowState } from "./manager-types";
import type { KeepInBounds, Rect, Size, SizeLimits, SnapZone, ZoneSplit } from "./types";

/** Everything needed to decide where a window may sit. */
export type Fit = {
  bounds: Size;
  mode: KeepInBounds;
  grab: Size;
  limits: SizeLimits;
  split: ZoneSplit;
};

export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function isRect(value: unknown): value is Rect {
  return typeof value === "object" && value !== null && "width" in value;
}

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || (isRect(a) && isRect(b) && sameRect(a, b));
}

/** Whether two windows hold the same values, rectangles compared by value. */
export function sameWindow(a: WindowState, b: WindowState): boolean {
  return (Object.keys(a) as (keyof WindowState)[]).every((key) => sameValue(a[key], b[key]));
}

/**
 * The registered window with this id, or `undefined`. Use it for ids that come from data: unlike
 * `state.windows[id]`, it does not find inherited properties such as "constructor".
 */
export function getWindow(state: WindowManagerState, id: string): WindowState | undefined {
  return Object.hasOwn(state.windows, id) ? state.windows[id] : undefined;
}

/**
 * Applies a patch to one window. Fields that already hold the same value keep their
 * identity, and when nothing differs the same state comes back, so callers can tell
 * "nothing changed" by comparing references.
 */
export function patchWindow(
  state: WindowManagerState,
  id: string,
  patch: Partial<WindowState>,
): WindowManagerState {
  const current = getWindow(state, id);
  if (current === undefined) return state;
  const next = { ...current };
  let changed = false;
  for (const key of Object.keys(patch) as (keyof WindowState)[]) {
    if (!sameValue(current[key], patch[key])) {
      Object.assign(next, { [key]: patch[key] });
      changed = true;
    }
  }
  return changed ? { ...state, windows: { ...state.windows, [id]: next } } : state;
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** Moves a window to the top of its band: normal windows stay below the always-on-top ones. */
export function raise(state: WindowManagerState, id: string): WindowManagerState {
  const win = getWindow(state, id);
  if (win === undefined) return state;
  const others = state.order.filter((other) => other !== id);
  const firstPinned = others.findIndex((other) => getWindow(state, other)?.alwaysOnTop === true);
  const at = win.alwaysOnTop || firstPinned === -1 ? others.length : firstPinned;
  const order = [...others.slice(0, at), id, ...others.slice(at)];
  return sameOrder(order, state.order) ? state : { ...state, order };
}

export function canBeActive(win: WindowState | undefined): win is WindowState {
  return win !== undefined && win.open && win.stage !== "minimized";
}

/** Keeps `activeId` valid: a window that stopped being a candidate hands focus to the topmost one. */
export function settleActive(state: WindowManagerState): WindowManagerState {
  if (state.activeId !== null && canBeActive(getWindow(state, state.activeId))) return state;
  const next = [...state.order].reverse().find((id) => canBeActive(getWindow(state, id))) ?? null;
  return next === state.activeId ? state : { ...state, activeId: next };
}

/**
 * Gives focus to `wanted` where it stands in the stack, if it can hold focus; otherwise keeps the
 * current active window if it still can, else the topmost one. A restored layout brings its own
 * stacking order, so the window it names is not raised.
 */
export function chooseActive(state: WindowManagerState, wanted: string | null): WindowManagerState {
  if (wanted === null || !canBeActive(getWindow(state, wanted))) return settleActive(state);
  return state.activeId === wanted ? state : { ...state, activeId: wanted };
}

/** Raises a window and gives it focus. Windows that cannot hold focus are left alone. */
export function activateWindow(state: WindowManagerState, id: string): WindowManagerState {
  if (!canBeActive(getWindow(state, id))) return state;
  const raised = raise(state, id);
  return raised.activeId === id ? raised : { ...raised, activeId: id };
}

/** Where a window belongs for its stage: the bounds, a snap zone, or its own rectangle clamped. */
export function fitRect(win: WindowState, { bounds, mode, grab, limits, split }: Fit): Rect {
  if (win.stage === "maximized") return { x: 0, y: 0, ...bounds };
  if (win.stage === "snapped" && win.zone !== null) return zoneRect(win.zone, bounds, split);
  return clampRect(win.rect, bounds, mode, limits, grab);
}

/** Maximizing keeps the rectangle from before, also when it comes from a snapped window. */
export function maximizePatch(win: WindowState, bounds: Size): Partial<WindowState> | null {
  if (win.stage === "minimized" || win.stage === "maximized") return null;
  return {
    stage: "maximized",
    zone: null,
    restoreRect: win.restoreRect ?? win.rect,
    rect: { x: 0, y: 0, ...bounds },
  };
}

export function snapPatch(
  win: WindowState,
  zone: SnapZone,
  bounds: Size,
  split: ZoneSplit,
): Partial<WindowState> {
  return {
    stage: "snapped",
    zone,
    restoreRect: win.restoreRect ?? win.rect,
    rect: zoneRect(zone, bounds, split),
  };
}

export function sameSplit(a: ZoneSplit, b: ZoneSplit): boolean {
  return a.x === b.x && a.yLeft === b.yLeft && a.yRight === b.yRight;
}

/** The state with these lines; the same state when they are the ones it has. */
export function withZoneSplit(state: WindowManagerState, split: ZoneSplit): WindowManagerState {
  return sameSplit(state.zoneSplit, split) ? state : { ...state, zoneSplit: split };
}

/**
 * Every snapped window back in its zone under the current lines, also the closed ones, so that
 * they come back where the lines are now. Minimized ones are fitted when they are restored.
 */
export function fitSnapped(state: WindowManagerState): WindowManagerState {
  if (state.bounds.width <= 0 || state.bounds.height <= 0) return state;
  return state.ids.reduce((next, id) => {
    const win = getWindow(next, id);
    if (win === undefined || !win.placed || win.stage !== "snapped" || win.zone === null) {
      return next;
    }
    return patchWindow(next, id, { rect: zoneRect(win.zone, next.bounds, next.zoneSplit) });
  }, state);
}

/** The snapped windows that are shown, with the limits that keep a line from crossing them. */
export function zoneHolders(
  state: WindowManagerState,
  limitsOf: (id: string) => SizeLimits,
): ZoneHolder[] {
  return state.ids.flatMap((id) => {
    const win = getWindow(state, id);
    return win !== undefined &&
      win.placed &&
      win.open &&
      win.stage === "snapped" &&
      win.zone !== null
      ? [{ id, zone: win.zone, limits: limitsOf(id) }]
      : [];
  });
}

/**
 * The lines a window entering `zone` finds. A line that another registered window holds (one
 * that is open and snapped, or minimized out of a snapped stage, at a zone that touches it)
 * stays where it is, since moving it would drag that window along. A closed window holds nothing:
 * closing is how a window is put away, and it is fitted again under the lines when it reopens.
 * The others start at the middle. A window that is already in `zone` changes nothing.
 */
export function entrySplit(state: WindowManagerState, id: string, zone: SnapZone): ZoneSplit {
  const self = getWindow(state, id);
  if (self?.stage === "snapped" && self.zone === zone) return state.zoneSplit;
  const held = new Set<string>();
  for (const other of state.ids) {
    const win = other === id ? undefined : getWindow(state, other);
    if (win === undefined || win.zone === null || !win.open) continue;
    const snapped =
      win.stage === "snapped" || (win.stage === "minimized" && win.prevStage === "snapped");
    if (snapped) for (const line of zoneLines(win.zone)) held.add(line);
  }
  const next = { ...state.zoneSplit };
  for (const line of zoneLines(zone)) if (!held.has(line)) next[line] = 0.5;
  return sameSplit(next, state.zoneSplit) ? state.zoneSplit : next;
}

/** Where a window would land in `zone` if it were dropped there now. */
export function landingRect(state: WindowManagerState, id: string, zone: SnapZone): Rect {
  return zoneRect(zone, state.bounds, entrySplit(state, id, zone));
}

/** Snaps a window into a zone under the lines it finds there, and fits the other snapped windows. */
export function enterZone(
  state: WindowManagerState,
  id: string,
  zone: SnapZone,
): WindowManagerState {
  const win = getWindow(state, id);
  if (win === undefined) return state;
  const split = entrySplit(state, id, zone);
  const next = withZoneSplit(state, split);
  return fitSnapped(patchWindow(next, id, snapPatch(win, zone, next.bounds, split)));
}

export function minimizePatch(win: WindowState): Partial<WindowState> | null {
  return win.stage === "minimized" ? null : { stage: "minimized", prevStage: win.stage };
}

/** Back from minimized to the stage it was in, or from maximized/snapped to the old rectangle. */
export function restorePatch(win: WindowState, fit: Fit): Partial<WindowState> | null {
  if (win.stage === "minimized") {
    const stage = win.prevStage ?? "normal";
    return { stage, prevStage: null, rect: fitRect({ ...win, stage }, fit) };
  }
  if (win.stage === "normal") return null;
  const target = win.restoreRect ?? win.rect;
  return {
    stage: "normal",
    zone: null,
    restoreRect: null,
    rect: clampRect(target, fit.bounds, fit.mode, fit.limits, fit.grab),
  };
}

/** Open, placed, not minimized, bottom first: the windows that arranging acts on. */
function arrangeable(state: WindowManagerState): WindowState[] {
  return state.order.flatMap((id) => {
    const win = getWindow(state, id);
    return win !== undefined && win.placed && canBeActive(win) ? [win] : [];
  });
}

/** Gives every arrangeable window the rectangle `place` returns for it; each becomes a normal window. */
export function arrange(
  state: WindowManagerState,
  place: (windows: WindowState[]) => Rect[],
): WindowManagerState {
  const windows = arrangeable(state);
  const rects = place(windows);
  return windows.reduce(
    (next, win, i) =>
      patchWindow(next, win.id, {
        stage: "normal",
        zone: null,
        restoreRect: null,
        rect: rects[i] ?? win.rect,
      }),
    state,
  );
}

/**
 * A window's rectangle for its cell: its own limits apply, with the maximum capped at the cell, so
 * a window stays inside its cell unless its minimum size forbids it.
 */
function fitCell(cell: Rect, { bounds, grab, limits }: Fit): Rect {
  const inCell = normalizeLimits({
    minSize: limits.minSize,
    maxSize: {
      width: Math.min(limits.maxSize.width, cell.width),
      height: Math.min(limits.maxSize.height, cell.height),
    },
    aspectRatio: limits.aspectRatio,
  });
  // Always "full": arranging exists to put every window on the surface, whatever the manager lets
  // a free window do.
  return clampRect(cell, bounds, "full", inCell, grab);
}

export function tileAll(
  state: WindowManagerState,
  gap: number,
  fitFor: (id: string) => Fit,
): WindowManagerState {
  return arrange(state, (windows) => {
    const cells = tileRects(windows.length, state.bounds, gap);
    return windows.map((win, i) => {
      const cell = cells[i];
      return cell === undefined ? win.rect : fitCell(cell, fitFor(win.id));
    });
  });
}

/** A staircase step for the window at `index`; a maximized or snapped one comes back at its old size. */
export function cascadeRect(win: WindowState, index: number, fit: Fit, offset: number): Rect {
  const size = win.stage === "normal" ? win.rect : (win.restoreRect ?? win.rect);
  const point = cascadePosition(index, size, fit.bounds, offset);
  const rect = { ...point, width: size.width, height: size.height };
  return clampRect(rect, fit.bounds, fit.mode, fit.limits, fit.grab);
}

export function cascadeAll(
  state: WindowManagerState,
  fitFor: (id: string) => Fit,
  offset: number,
): WindowManagerState {
  return arrange(state, (windows) =>
    windows.map((win, i) => cascadeRect(win, i, fitFor(win.id), offset)),
  );
}

/** Takes a window out of the registry's state; its id vanishes from every list. */
export function removeWindow(state: WindowManagerState, id: string): WindowManagerState {
  return {
    ...state,
    windows: Object.fromEntries(Object.entries(state.windows).filter(([key]) => key !== id)),
    ids: state.ids.filter((other) => other !== id),
    order: state.order.filter((other) => other !== id),
  };
}

/**
 * Moves focus to the next (or previous) open window in registration order, not stacking order,
 * which activating itself rewrites.
 */
export function cycle(state: WindowManagerState, step: 1 | -1): WindowManagerState {
  const eligible = state.ids.filter((id) => canBeActive(getWindow(state, id)));
  const first = eligible[0];
  const last = eligible.at(-1);
  if (first === undefined || last === undefined) return state;
  const at = state.activeId === null ? -1 : eligible.indexOf(state.activeId);
  const target =
    at === -1
      ? step === 1
        ? first
        : last
      : eligible[(at + step + eligible.length) % eligible.length];
  return target === undefined || target === state.activeId ? state : activateWindow(state, target);
}

const pinned = (state: WindowManagerState, id: string) =>
  getWindow(state, id)?.alwaysOnTop === true;

/**
 * Puts the windows a remembered order mentions in that order and the others above them, in the
 * order they had; always-on-top windows stay above everything else.
 */
export function applyOrder(
  state: WindowManagerState,
  listed: readonly string[],
): WindowManagerState {
  const known = new Set(listed.filter((id) => getWindow(state, id) !== undefined));
  const merged = [...known, ...state.order.filter((id) => !known.has(id))];
  const order = [
    ...merged.filter((id) => !pinned(state, id)),
    ...merged.filter((id) => pinned(state, id)),
  ];
  return sameOrder(order, state.order) ? state : { ...state, order };
}

/**
 * Where a window that registers from a remembered entry belongs: just below the first window of
 * its band that the remembered order puts above it, else on top of the band. It is not raised or
 * focused, so restoring a layout does not reshuffle it.
 */
export function placeByLayout(
  state: WindowManagerState,
  id: string,
  rank: ReadonlyMap<string, number>,
): WindowManagerState {
  const win = getWindow(state, id);
  if (win === undefined) return state;
  const others = state.order.filter((other) => other !== id);
  const firstPinned = others.findIndex((other) => pinned(state, other));
  const pinnedAt = firstPinned === -1 ? others.length : firstPinned;
  const [bandStart, bandEnd] = win.alwaysOnTop ? [pinnedAt, others.length] : [0, pinnedAt];
  const mine = rank.get(id);
  let at = bandEnd;
  if (mine !== undefined) {
    for (let i = bandStart; i < bandEnd; i++) {
      const other = others[i];
      const theirs = other === undefined ? undefined : rank.get(other);
      if (theirs !== undefined && theirs > mine) {
        at = i;
        break;
      }
    }
  }
  return { ...state, order: [...others.slice(0, at), id, ...others.slice(at)] };
}

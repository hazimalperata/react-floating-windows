import { cascadePosition, tileRects } from "./geometry/arrange";
import { clampRect } from "./geometry/clamp";
import { zoneRect } from "./geometry/zones";
import type { ManagerState, WindowState } from "./manager-types";
import type { KeepInBounds, Rect, Size, SizeLimits, SnapZone } from "./types";

/** Everything needed to decide where a window may sit. */
export type Fit = { bounds: Size; mode: KeepInBounds; grab: Size; limits: SizeLimits };

export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function isRect(value: unknown): value is Rect {
  return typeof value === "object" && value !== null && "width" in value;
}

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || (isRect(a) && isRect(b) && sameRect(a, b));
}

/** `Object.hasOwn` so that an id such as "constructor" is not found on the prototype. */
export function getWindow(state: ManagerState, id: string): WindowState | undefined {
  return Object.hasOwn(state.windows, id) ? state.windows[id] : undefined;
}

/**
 * Applies a patch to one window. Fields that already hold the same value keep their
 * identity, and when nothing differs the same state comes back, so callers can tell
 * "nothing changed" by comparing references.
 */
export function patchWindow(
  state: ManagerState,
  id: string,
  patch: Partial<WindowState>,
): ManagerState {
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
export function raise(state: ManagerState, id: string): ManagerState {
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
export function settleActive(state: ManagerState): ManagerState {
  if (state.activeId !== null && canBeActive(getWindow(state, state.activeId))) return state;
  const next = [...state.order].reverse().find((id) => canBeActive(getWindow(state, id))) ?? null;
  return next === state.activeId ? state : { ...state, activeId: next };
}

/** Raises a window and gives it focus. Windows that cannot hold focus are left alone. */
export function activateWindow(state: ManagerState, id: string): ManagerState {
  if (!canBeActive(getWindow(state, id))) return state;
  const raised = raise(state, id);
  return raised.activeId === id ? raised : { ...raised, activeId: id };
}

/** Where a window belongs for its stage: the bounds, a snap zone, or its own rectangle clamped. */
export function fitRect(win: WindowState, { bounds, mode, grab, limits }: Fit): Rect {
  if (win.stage === "maximized") return { x: 0, y: 0, ...bounds };
  if (win.stage === "snapped" && win.zone !== null) return zoneRect(win.zone, bounds);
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

export function snapPatch(win: WindowState, zone: SnapZone, bounds: Size): Partial<WindowState> {
  return {
    stage: "snapped",
    zone,
    restoreRect: win.restoreRect ?? win.rect,
    rect: zoneRect(zone, bounds),
  };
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
function arrangeable(state: ManagerState): WindowState[] {
  return state.order.flatMap((id) => {
    const win = getWindow(state, id);
    return win !== undefined && win.placed && canBeActive(win) ? [win] : [];
  });
}

/** Gives every arrangeable window the rectangle `place` returns for it; each becomes a normal window. */
export function arrange(
  state: ManagerState,
  place: (windows: WindowState[]) => Rect[],
): ManagerState {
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

export function tileAll(state: ManagerState, gap: number): ManagerState {
  return arrange(state, (windows) => tileRects(windows.length, state.bounds, gap));
}

/** A staircase step for the window at `index`; a maximized or snapped one comes back at its old size. */
export function cascadeRect(win: WindowState, index: number, fit: Fit, offset: number): Rect {
  const size = win.stage === "normal" ? win.rect : (win.restoreRect ?? win.rect);
  const point = cascadePosition(index, size, fit.bounds, offset);
  const rect = { ...point, width: size.width, height: size.height };
  return clampRect(rect, fit.bounds, fit.mode, fit.limits, fit.grab);
}

export function cascadeAll(
  state: ManagerState,
  fitFor: (id: string) => Fit,
  offset: number,
): ManagerState {
  return arrange(state, (windows) =>
    windows.map((win, i) => cascadeRect(win, i, fitFor(win.id), offset)),
  );
}

/** Takes a window out of the registry's state; its id vanishes from every list. */
export function removeWindow(state: ManagerState, id: string): ManagerState {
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
export function cycle(state: ManagerState, step: 1 | -1): ManagerState {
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

const pinned = (state: ManagerState, id: string) => getWindow(state, id)?.alwaysOnTop === true;

/**
 * Puts the windows a remembered order mentions in that order and the others above them, in the
 * order they had; always-on-top windows stay above everything else.
 */
export function applyOrder(state: ManagerState, listed: readonly string[]): ManagerState {
  const known = listed.filter((id) => getWindow(state, id) !== undefined);
  const merged = [...known, ...state.order.filter((id) => !known.includes(id))];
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
  state: ManagerState,
  id: string,
  listed: readonly string[],
): ManagerState {
  const win = getWindow(state, id);
  if (win === undefined) return state;
  const others = state.order.filter((other) => other !== id);
  const firstPinned = others.findIndex((other) => pinned(state, other));
  const pinnedAt = firstPinned === -1 ? others.length : firstPinned;
  const [bandStart, bandEnd] = win.alwaysOnTop ? [pinnedAt, others.length] : [0, pinnedAt];
  const mine = listed.indexOf(id);
  let at = bandEnd;
  if (mine !== -1) {
    for (let i = bandStart; i < bandEnd; i++) {
      const other = others[i];
      if (other !== undefined && listed.indexOf(other) > mine) {
        at = i;
        break;
      }
    }
  }
  return { ...state, order: [...others.slice(0, at), id, ...others.slice(at)] };
}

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

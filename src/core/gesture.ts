import { clampRect } from "./geometry/clamp";
import { resizeDelta, resizeRect } from "./geometry/resize";
import { snapMove, snapResize } from "./geometry/snap";
import { dropTargetAt } from "./geometry/zones";
import type { GestureHandle, GestureState, WindowManagerState, WindowState } from "./manager-types";
import {
  activateWindow,
  canBeActive,
  type Fit,
  fitRect,
  getWindow,
  maximizePatch,
  enterZone,
  patchWindow,
} from "./transitions";
import type { DropTarget, Point, Rect, ResizeDirection, SnapOptions } from "./types";
import { isObject, isSoundRect, mergeSnap } from "./validate";

/** What a gesture reads on every frame; cached so that a frame never walks the whole state. */
export type Env = Fit & { snap: SnapOptions | false; others: readonly Rect[] };

/** What the store lends to the gestures; they never touch its closure otherwise. */
export type GestureHost = {
  state(): WindowManagerState;
  commit(next: WindowManagerState): void;
  /** Moves the rectangle a DOM layer draws, and tells its listeners if it changed. */
  setLive(id: string, rect: Rect): void;
  fit(id: string): Fit;
  env(id: string): Env;
};

type Session = {
  id: string;
  direction: ResizeDirection | null;
  /** The window as it was before anything changed; cancelling puts these fields back. */
  origin: WindowState;
  env: Env;
  /** Deltas are measured from this rectangle and pointer; a tear-off replaces both. */
  start: Rect;
  from: Point;
  /** Set while a maximized or snapped window has not been torn off yet. */
  grab: Point | null;
  released: boolean;
  /** The bounds or limits changed underneath; the window is fitted again when it lands. */
  stale: boolean;
  rect: Rect;
  target: DropTarget | null;
};

/** What snapping may line up with: the other windows that are on the surface right now. */
export function otherRects(state: WindowManagerState, id: string): Rect[] {
  return state.ids.flatMap((other) => {
    const win = getWindow(state, other);
    return other !== id && win !== undefined && win.placed && canBeActive(win) ? [win.rect] : [];
  });
}

const isPoint = (p: unknown): p is Point =>
  isObject(p) && Number.isFinite(p.x) && Number.isFinite(p.y);

const DIRECTIONS: readonly unknown[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] satisfies ResizeDirection[];

const isDirection = (value: unknown): value is ResizeDirection => DIRECTIONS.includes(value);

/** The resize direction of a gesture kind, `null` for a move, or `undefined` for an unknown kind. */
function directionOf(kind: unknown): ResizeDirection | null | undefined {
  if (kind === "move") return null;
  return isObject(kind) && isDirection(kind.resize) ? kind.resize : undefined;
}

/** The manager's snapping with the window's own options on top; `false` turns it off. */
export function effectiveSnap(
  base: SnapOptions,
  own: Partial<SnapOptions> | false | undefined,
): SnapOptions | false {
  return own === false ? false : mergeSnap(base, own);
}

// The merge leaves `grid` either null or a usable spacing.
const snapsRects = (snap: SnapOptions | false): snap is SnapOptions =>
  snap !== false && (snap.edges || snap.windows || snap.grid !== null);

function gestureState(s: Session): GestureState {
  return {
    id: s.id,
    kind: s.direction === null ? "move" : "resize",
    direction: s.direction,
    dropTarget: s.target,
  };
}

/** Where a maximized or snapped window lands when it is pulled away from the edge. */
function tornRect(s: Session, grab: Point, pointer: Point): Rect {
  const size = s.origin.restoreRect ?? s.origin.rect;
  const { bounds, mode, limits, grab: area } = s.env;
  return clampRect(
    {
      x: pointer.x - grab.x * size.width,
      y: pointer.y - grab.y,
      width: size.width,
      height: size.height,
    },
    bounds,
    mode,
    limits,
    area,
  );
}

export function createGestures(host: GestureHost) {
  let session: Session | null = null;

  function update(s: Session, pointer: Point): void {
    if (session !== s || !isPoint(pointer)) return;
    const { env } = s;
    // Worked out before the session changes, so that a frame that is dropped leaves no trace.
    const torn = s.direction === null && s.grab !== null ? tornRect(s, s.grab, pointer) : null;
    const release = s.direction !== null && !s.released && s.origin.stage === "snapped";
    const start = torn ?? s.start;
    const from = torn === null ? s.from : pointer;
    let target: DropTarget | null = null;
    let rect: Rect;

    if (s.direction === null) {
      const moved = {
        ...start,
        x: start.x + pointer.x - from.x,
        y: start.y + pointer.y - from.y,
      };
      const snapped = snapsRects(env.snap)
        ? snapMove(moved, { bounds: env.bounds, others: env.others, options: env.snap })
        : moved;
      rect = clampRect(snapped, env.bounds, env.mode, env.limits, env.grab);
      // A drop target needs zones, which a window can switch off for itself.
      if (env.snap !== false && env.snap.zones) {
        target = dropTargetAt(pointer, env.bounds, env.snap.threshold);
      }
    } else {
      const { direction } = s;
      const delta = { x: pointer.x - from.x, y: pointer.y - from.y };
      rect = resizeRect(start, direction, delta, env.limits, env.bounds);
      if (snapsRects(env.snap)) {
        const snapped = snapResize(rect, direction, {
          bounds: env.bounds,
          others: env.others,
          options: env.snap,
        });
        // The snap is a wish: limits, ratio and bounds win, so it goes through the resize again.
        const wanted = resizeDelta(start, direction, snapped);
        rect = resizeRect(start, direction, wanted, env.limits, env.bounds);
      }
      // The resize keeps the dragged edges inside the bounds, but in titlebar mode the window
      // may be pushed past the point where its title bar can be reached; moving it back wins.
      if (env.mode === "titlebar") {
        rect = clampRect(rect, env.bounds, "titlebar", env.limits, env.grab);
      }
    }

    // Huge pointer deltas can overflow; such a frame is skipped and the window stays where it was.
    if (!isSoundRect(rect) || (torn !== null && !isSoundRect(torn))) return;
    let patch: Partial<WindowState> | null = null;
    if (torn !== null) {
      s.start = torn;
      s.from = { x: pointer.x, y: pointer.y };
      s.grab = null;
      patch = { stage: "normal", zone: null, restoreRect: null, rect: torn };
    }
    if (release) {
      s.released = true;
      patch = { stage: "normal", zone: null, restoreRect: null };
    }

    s.rect = rect;
    host.setLive(s.id, rect);
    // A rectangle listener may have ended the gesture (closed the window, say); what this frame
    // was about to write belongs to a session that no longer exists. The commit of the unchanged
    // state still runs, so that an error a listener threw reaches the caller.
    if (session !== s) return host.commit(host.state());

    // Most frames end here: only the live rectangle moved and the snapshot stays as it is.
    let next = host.state();
    if (patch !== null) next = patchWindow(next, s.id, patch);
    if (target !== s.target) {
      s.target = target;
      next = { ...next, gesture: gestureState(s) };
    }
    host.commit(next);
  }

  /** Ends the running gesture, if it is this one (or any, without an id), and undoes its changes. */
  function cancel(state: WindowManagerState, id?: string): WindowManagerState {
    const s = session;
    if (s === null || (id !== undefined && s.id !== id)) return state;
    session = null;
    const ended = { ...state, gesture: null };
    const { origin } = s;
    if (getWindow(ended, s.id) === undefined) return ended;
    // If the bounds or limits changed meanwhile, the old rectangle goes through the fit again;
    // otherwise it comes back exactly, since fitting it again could drift under a ratio.
    return patchWindow(ended, s.id, {
      stage: origin.stage,
      zone: origin.zone,
      restoreRect: origin.restoreRect,
      rect: s.stale ? fitRect(origin, host.fit(s.id)) : origin.rect,
    });
  }

  function commit(s: Session): void {
    if (session !== s) return;
    session = null;
    const state = host.state();
    const ended = { ...state, gesture: null };
    const win = getWindow(ended, s.id);
    if (win === undefined) return host.commit(ended);
    // On a torn-off window `win.rect` is the torn rectangle, so the zone remembers that.
    if (s.target !== null && s.target !== "maximize") {
      return host.commit(enterZone(ended, s.id, s.target));
    }
    const landed = s.target === null ? null : maximizePatch(win, state.bounds);
    const rect = s.stale ? fitRect({ ...win, rect: s.rect }, host.fit(s.id)) : s.rect;
    host.commit(patchWindow(ended, s.id, landed ?? { rect }));
  }

  function begin(
    id: string,
    kind: "move" | { resize: ResizeDirection },
    pointer: Point,
  ): GestureHandle | null {
    const state = host.state();
    const win = getWindow(state, id);
    if (session !== null || win === undefined || !win.placed || !canBeActive(win)) return null;
    const direction = directionOf(kind);
    if (direction === undefined || !isPoint(pointer)) return null;
    if (direction !== null && win.stage === "maximized") return null;

    const loose = direction === null && (win.stage === "maximized" || win.stage === "snapped");
    const s: Session = {
      id,
      direction,
      origin: win,
      env: host.env(id),
      start: win.rect,
      from: { x: pointer.x, y: pointer.y },
      grab: loose
        ? {
            // Fractions of the width and a plain offset: the torn window is smaller.
            x: win.rect.width > 0 ? clamp01((pointer.x - win.rect.x) / win.rect.width) : 0.5,
            y: pointer.y - win.rect.y,
          }
        : null,
      released: false,
      stale: false,
      rect: win.rect,
      target: null,
    };
    session = s;
    host.commit({ ...activateWindow(state, id), gesture: gestureState(s) });
    return { update: (p) => update(s, p), commit: () => commit(s), cancel: () => cancelOwn(s) };
  }

  function cancelOwn(s: Session): void {
    if (session === s) host.commit(cancel(host.state()));
  }

  return {
    begin,
    cancel,
    running: (id: string) => session?.id === id,
    /**
     * Re-reads what later frames snap to and fit in. `stale` says the bounds or the limits changed,
     * so the window is fitted again when it lands or is cancelled.
     */
    refresh(stale: boolean): void {
      if (session === null) return;
      session.env = host.env(session.id);
      if (stale) session.stale = true;
    },
  };
}

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

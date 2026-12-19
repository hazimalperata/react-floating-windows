import { clampRect } from "./geometry/clamp";
import { resizeRect } from "./geometry/resize";
import { snapMove, snapResize } from "./geometry/snap";
import { dropTargetAt } from "./geometry/zones";
import type { Gesture, GestureState, ManagerState, WindowState } from "./manager-types";
import {
  activateWindow,
  canBeActive,
  type Fit,
  fitRect,
  getWindow,
  maximizePatch,
  patchWindow,
  snapPatch,
} from "./transitions";
import type { DropTarget, Point, Rect, ResizeDirection, SnapOptions } from "./types";

/** What a gesture reads on every frame; cached so that a frame never walks the whole state. */
export type Env = Fit & { snap: SnapOptions | false; others: readonly Rect[] };

/** What the store lends to the gestures; they never touch its closure otherwise. */
export type GestureHost = {
  state(): ManagerState;
  commit(next: ManagerState): void;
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
  tornAt: Rect | null;
  released: boolean;
  /** The bounds or limits changed underneath; the window is fitted again when it lands. */
  stale: boolean;
  rect: Rect;
  target: DropTarget | null;
};

/** What snapping may line up with: the other windows that are on the surface right now. */
export function otherRects(state: ManagerState, id: string): Rect[] {
  return state.ids.flatMap((other) => {
    const win = getWindow(state, other);
    return other !== id && win !== undefined && win.placed && canBeActive(win) ? [win.rect] : [];
  });
}

const isPoint = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y);

/** The manager's snapping with the window's own options on top; `false` turns it off. */
export function effectiveSnap(
  base: SnapOptions,
  own: Partial<SnapOptions> | false | undefined,
): SnapOptions | false {
  if (own === false) return false;
  const merged = { ...base };
  for (const [key, value] of Object.entries(own ?? {})) {
    if (value !== undefined) Object.assign(merged, { [key]: value });
  }
  return merged;
}

const snapsRects = (snap: SnapOptions | false): snap is SnapOptions =>
  snap !== false && (snap.edges || snap.windows || (snap.grid !== null && snap.grid > 0));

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
    let patch: Partial<WindowState> | null = null;
    let target: DropTarget | null = null;
    let rect: Rect;

    if (s.direction === null) {
      if (s.grab !== null) {
        const torn = tornRect(s, s.grab, pointer);
        s.tornAt = torn;
        s.start = torn;
        s.from = pointer;
        s.grab = null;
        patch = { stage: "normal", zone: null, restoreRect: null, rect: torn };
      }
      const moved = {
        ...s.start,
        x: s.start.x + pointer.x - s.from.x,
        y: s.start.y + pointer.y - s.from.y,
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
      if (!s.released && s.origin.stage === "snapped") {
        s.released = true;
        patch = { stage: "normal", zone: null, restoreRect: null };
      }
      const delta = { x: pointer.x - s.from.x, y: pointer.y - s.from.y };
      rect = resizeRect(s.start, s.direction, delta, env.limits, env.bounds);
      if (snapsRects(env.snap)) {
        rect = snapResize(rect, s.direction, {
          bounds: env.bounds,
          others: env.others,
          options: env.snap,
        });
      }
    }

    s.rect = rect;
    host.setLive(s.id, rect);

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
  function cancel(state: ManagerState, id?: string): ManagerState {
    const s = session;
    if (s === null || (id !== undefined && s.id !== id)) return state;
    session = null;
    const ended = { ...state, gesture: null };
    const { origin } = s;
    if (getWindow(ended, s.id) === undefined) return ended;
    // The bounds may have changed meanwhile, so the old rectangle goes through the fit again.
    return patchWindow(ended, s.id, {
      stage: origin.stage,
      zone: origin.zone,
      restoreRect: origin.restoreRect,
      rect: fitRect(origin, host.fit(s.id)),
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
    const landed =
      s.target === null
        ? null
        : s.target === "maximize"
          ? maximizePatch(win, state.bounds)
          : snapPatch(win, s.target, state.bounds);
    const rect = s.stale ? fitRect({ ...win, rect: s.rect }, host.fit(s.id)) : s.rect;
    host.commit(patchWindow(ended, s.id, landed ?? { rect }));
  }

  function begin(
    id: string,
    kind: "move" | { resize: ResizeDirection },
    pointer: Point,
  ): Gesture | null {
    const state = host.state();
    const win = getWindow(state, id);
    if (session !== null || win === undefined || !win.placed || !canBeActive(win)) return null;
    if (typeof pointer !== "object" || pointer === null || !isPoint(pointer)) return null;
    const direction = kind === "move" ? null : kind.resize;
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
      tornAt: null,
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
    /** The surface or the limits changed: later frames use the new values and the landing is fitted. */
    refresh(): void {
      if (session === null) return;
      session.env = host.env(session.id);
      session.stale = true;
    },
  };
}

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

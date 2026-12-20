import { clampRect } from "./geometry/clamp";
import { resizeDelta, resizeRect } from "./geometry/resize";
import { snapMove, snapResize } from "./geometry/snap";
import {
  dragLines,
  dropTargetAt,
  linkedLines,
  zoneRect,
  type ZoneHolder,
  type ZoneLine,
} from "./geometry/zones";
import type { GestureHandle, GestureState, WindowManagerState, WindowState } from "./manager-types";
import {
  activateWindow,
  canBeActive,
  type Fit,
  fitRect,
  fitSnapped,
  getWindow,
  maximizePatch,
  enterZone,
  patchWindow,
  withZoneSplit,
} from "./transitions";
import type { DropTarget, Point, Rect, ResizeDirection, SnapOptions, ZoneSplit } from "./types";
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
  /** The snapped windows that are shown, with the limits that keep a line from crossing them. */
  zoned(): ZoneHolder[];
};

/** A resize at a zone line: the lines it moves, and the snapped windows that follow them. */
type Linked = {
  lines: readonly ZoneLine[];
  /** The lines as they were when the gesture began; the pointer's distance is added to these. */
  from: ZoneSplit;
  threshold: number;
  holders: ZoneHolder[];
  delta: Point;
  /** The state's lines, with the session's own lines as the pointer puts them now. */
  split: ZoneSplit;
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
  linked: Linked | null;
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

/** `base` with the given lines taken from `source`; `base` itself when they already agree. */
function withLines(base: ZoneSplit, lines: readonly ZoneLine[], source: ZoneSplit): ZoneSplit {
  let next = base;
  for (const line of lines)
    if (next[line] !== source[line]) next = { ...next, [line]: source[line] };
  return next;
}

export function createGestures(host: GestureHost) {
  let session: Session | null = null;

  /** Works the lines out again for the current state, and draws every window that follows them. */
  function follow(s: Session, linked: Linked): void {
    const { bounds } = s.env;
    const dragged = dragLines(
      linked.from,
      linked.lines,
      linked.delta,
      bounds,
      linked.holders,
      linked.threshold,
    );
    linked.split = withLines(host.state().zoneSplit, linked.lines, dragged);
    const { holders } = linked;
    for (const { id, zone } of holders) {
      // A listener may have ended the session; the rest is drawn by the store from the snapshot.
      // One that changed the windows has had them drawn again by a nested refresh, which replaced
      // the list: what is left of this one may name a window that no longer follows.
      if (session !== s || linked.holders !== holders) return;
      const rect = zoneRect(zone, bounds, linked.split);
      host.setLive(id, rect);
      if (id === s.id) s.rect = rect;
    }
  }

  function updateLinked(s: Session, linked: Linked, pointer: Point): void {
    const delta = { x: pointer.x - s.from.x, y: pointer.y - s.from.y };
    // A pointer so far away that the distance overflows is skipped, as in any other frame.
    if (!isPoint(delta)) return;
    linked.delta = delta;
    follow(s, linked);
    // The live rectangles moved and the snapshot stays, so this commit changes nothing; it still
    // runs so that an error a listener threw reaches the caller.
    host.commit(host.state());
  }

  function update(s: Session, reported: Point): void {
    if (session !== s || !isPoint(reported)) return;
    if (s.linked !== null) return updateLinked(s, s.linked, reported);
    const { env } = s;
    // A cursor cannot leave a screen, so a window that is dragged never takes the spot it was
    // grabbed by off the surface: the user can always grab it there again. The same point finds
    // the drop target, and a resize follows the pointer wherever it goes.
    const pointer =
      s.direction === null
        ? {
            x: Math.min(Math.max(reported.x, 0), env.bounds.width),
            y: Math.min(Math.max(reported.y, 0), env.bounds.height),
          }
        : reported;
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
    if (s.linked !== null) {
      // Lines another action moved meanwhile stay as that action left them.
      const merged = withLines(state.zoneSplit, s.linked.lines, s.linked.split);
      return host.commit(fitSnapped(withZoneSplit(ended, merged)));
    }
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

    const env = host.env(id);
    const lines =
      direction !== null && win.stage === "snapped" && win.zone !== null
        ? linkedLines(win.zone, direction)
        : null;
    const linked: Linked | null =
      lines !== null && env.snap !== false && env.snap.linkedResize
        ? {
            lines,
            from: state.zoneSplit,
            threshold: env.snap.threshold,
            holders: host.zoned(),
            delta: { x: 0, y: 0 },
            split: state.zoneSplit,
          }
        : null;
    const loose = direction === null && (win.stage === "maximized" || win.stage === "snapped");
    const s: Session = {
      id,
      direction,
      origin: win,
      env,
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
      linked,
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
    /** Whether the gesture draws this window: its own, or one that follows its lines. */
    drives: (id: string) =>
      session?.id === id || session?.linked?.holders.some((holder) => holder.id === id) === true,
    /**
     * Re-reads what later frames snap to and fit in. `stale` says the bounds or the limits changed,
     * so the window is fitted again when it lands or is cancelled.
     */
    refresh(stale: boolean): void {
      if (session === null) return;
      const s = session;
      s.env = host.env(s.id);
      if (stale) s.stale = true;
      if (s.linked !== null) {
        s.linked.holders = host.zoned();
        follow(s, s.linked);
      }
    },
  };
}

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

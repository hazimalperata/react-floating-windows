import type { Stage } from "../../core";
import type { WindowPartState } from "../context";

export type Exit = "close" | "minimize";

/** How a frame that is shown again arrives: from closed, or from minimized. */
export type Enter = "open" | "restore";

/** Slack on top of the longest animation, for a browser that never reports one as finished. */
export const EXIT_MARGIN_MS = 50;

/** On screen: open, and not minimized while minimized frames are hidden. */
export function isShown(open: boolean, stage: Stage, hideWhenMinimized: boolean): boolean {
  return open && !(stage === "minimized" && hideWhenMinimized);
}

export type Presence = {
  /** Registered (z !== 0) and the surface exists. */
  ready: boolean;
  /** `isShown` at the last render. */
  shown: boolean;
  /** `state.open` at the last render. */
  open: boolean;
  /** The part state of the last render in which the frame was shown. */
  last: WindowPartState;
  exit: Exit | null;
  /** Set for the first frame after the window is shown again, never at first sight. */
  enter: Enter | null;
};

export function initialPresence(state: WindowPartState): Presence {
  return { ready: false, shown: false, open: state.open, last: state, exit: null, enter: null };
}

/**
 * What the frame knows about its past from one render to the next. It returns `prev` itself
 * when nothing changed: the render-phase update in `Frame` depends on that to stop.
 */
export function nextPresence(
  prev: Presence,
  ready: boolean,
  shown: boolean,
  state: WindowPartState,
): Presence {
  let last: WindowPartState;
  let exit: Exit | null;
  let enter: Enter | null;
  if (!ready || !prev.ready || prev.last.id !== state.id) {
    last = state;
    exit = null;
    enter = null;
  } else if (shown) {
    // Shown again also ends an exit that was interrupted; that frame never left, so it has
    // nothing to enter from.
    last = state;
    exit = null;
    enter = prev.shown ? prev.enter : prev.exit !== null ? null : prev.open ? "restore" : "open";
  } else if (prev.shown) {
    last = prev.last;
    exit = state.open ? "minimize" : "close";
    enter = null;
  } else {
    last = prev.last;
    exit = prev.exit !== null && !state.open ? "close" : prev.exit;
    enter = null;
  }
  if (
    prev.ready === ready &&
    prev.shown === shown &&
    prev.open === state.open &&
    prev.last === last &&
    prev.exit === exit &&
    prev.enter === enter
  ) {
    return prev;
  }
  return { ready, shown, open: state.open, last, exit, enter };
}

/**
 * Calls `done` when the finite animations of `node` itself have finished: synchronously when
 * there are none. When it has to wait, `settle` runs `done` instead: the caller makes it
 * commit at once, because a commit that waits for React's own scheduling is painted after the
 * animation has ended, as one frame of the resting style. Returns a function that drops the wait.
 */
export function waitForExit(
  node: Element,
  done: () => void,
  settle: (done: () => void) => void = (run) => run(),
): () => void {
  let waiting = true;
  const wait: { timer?: ReturnType<typeof setTimeout> } = {};
  const finish = () => {
    if (!waiting) return;
    waiting = false;
    clearTimeout(wait.timer);
    settle(done);
  };
  // jsdom and some other test environments have no Web Animations API: there is nothing to
  // wait for, and a close must not throw there.
  if (typeof node.getAnimations !== "function") {
    waiting = false;
    done();
    return () => undefined;
  }
  // Reading the list flushes styles, so the transitions the exit attributes started are in it.
  const running = node
    .getAnimations()
    .filter(
      (animation) =>
        animation.playState !== "finished" &&
        Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)),
    );
  if (running.length === 0) {
    waiting = false;
    done();
    return () => undefined;
  }
  // The timing is in the animation's local time, which runs at `playbackRate` times the clock.
  // A rate of 0 is a paused animation: it has no end on the clock, and only the others count.
  // If they are all at rate 0, the local time is the best bound there is.
  const local = (animation: Animation) => {
    const timing = animation.effect?.getComputedTiming();
    return Number(timing?.endTime) - Number(timing?.localTime ?? 0);
  };
  const moving = running.filter((animation) => animation.playbackRate !== 0);
  const remaining = Math.max(
    0,
    ...(moving.length === 0
      ? running.map(local)
      : moving.map((animation) => local(animation) / Math.abs(animation.playbackRate))),
  );
  // A paused animation never finishes; the timer is what ends the wait for it.
  wait.timer = setTimeout(finish, Math.max(0, remaining) + EXIT_MARGIN_MS);
  // A cancelled animation settles too, and counts as finished.
  void Promise.allSettled(running.map((animation) => animation.finished)).then(finish);
  return () => {
    waiting = false;
    clearTimeout(wait.timer);
  };
}

import type { Rect, WindowManagerStore } from "react-floating-windows";
import { motionEnabled } from "../useMotionEnabled";
import { squash, squashTarget } from "./squash";

/**
 * The page's own throw, written on top of the library's public methods. The library moves the
 * window while it is dragged; this code only watches the live rectangle (`onRectChange`), and
 * after the drop (`onRectChangeEnd`) keeps the window going with `moveTo`.
 *
 *  - launch speed comes from the pointer samples of the last 100 ms, capped;
 *  - exponential friction, time based, so the result does not depend on the frame rate;
 *  - a soft bounce off the surface edges, restitution 0.45;
 *  - it stops below 8 px/s, and stops at once when the window is pressed, moved by a key,
 *    snapped, tiled or resized (any rectangle change this code did not make).
 */

const RESTITUTION = 0.45;
const MAX_SPEED = 2600;
const MIN_LAUNCH = 140;
const STOP_BELOW = 8;
const SAMPLE_WINDOW_MS = 100;
const STALE_MS = 70;
const BASE_FRICTION = 2.7;

type Sample = { t: number; x: number; y: number };

export type ThrowHooks = {
  store: WindowManagerStore;
  id: string;
  getFrame: () => HTMLElement | null;
  /** Called with the live rectangle and velocity (px/s) whenever the window moves. */
  onMove?: (rect: Rect, vx: number, vy: number) => void;
  /** Called once a throw has come to rest. */
  onSettle?: (rect: Rect) => void;
};

export type Thrower = {
  rectChange: (rect: Rect) => void;
  rectChangeEnd: (rect: Rect) => void;
  cancel: () => void;
  dispose: () => void;
};

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function isPhone(): boolean {
  return window.matchMedia("(max-width: 700px)").matches;
}

export function createThrower(hooks: ThrowHooks): Thrower {
  const { store, id, getFrame } = hooks;
  let samples: Sample[] = [];
  let raf = 0;
  let own = false;
  let lean = 0;

  const dragging = () => {
    const gesture = store.getSnapshot().gesture;
    return gesture !== null && gesture.id === id && gesture.kind === "move";
  };

  const setLean = (value: number) => {
    lean = value;
    const frame = getFrame();
    if (frame === null) return;
    if (value === 0) frame.style.removeProperty("--lean");
    else frame.style.setProperty("--lean", `${value.toFixed(2)}deg`);
  };

  const stop = () => {
    if (raf !== 0) cancelAnimationFrame(raf);
    raf = 0;
  };

  const rectChange = (rect: Rect) => {
    if (own) return;
    if (!dragging()) {
      // A key, a snap, a tile or a resize moved it: never fight that.
      stop();
      return;
    }
    stop();
    const now = performance.now();
    const previous = samples[samples.length - 1];
    samples.push({ t: now, x: rect.x, y: rect.y });
    samples = samples.filter((sample) => now - sample.t <= SAMPLE_WINDOW_MS * 2);
    if (motionEnabled() && previous !== undefined && now > previous.t) {
      const vx = ((rect.x - previous.x) / (now - previous.t)) * 1000;
      const target = clamp(vx / 500, -1, 1) * 1.2 * (isPhone() ? 0.5 : 1);
      setLean(lean + (target - lean) * 0.35);
      hooks.onMove?.(rect, vx, ((rect.y - previous.y) / (now - previous.t)) * 1000);
    }
  };

  const launchVelocity = (): { vx: number; vy: number } | null => {
    const now = performance.now();
    const recent = samples.filter((sample) => now - sample.t <= SAMPLE_WINDOW_MS);
    samples = [];
    if (recent.length < 2) return null;
    const first = recent[0]!;
    const last = recent[recent.length - 1]!;
    if (now - last.t > STALE_MS) return null;
    const span = last.t - first.t;
    if (span < 16) return null;
    let vx = ((last.x - first.x) / span) * 1000;
    let vy = ((last.y - first.y) / span) * 1000;
    const speed = Math.hypot(vx, vy);
    if (speed < MIN_LAUNCH) return null;
    if (speed > MAX_SPEED) {
      vx = (vx / speed) * MAX_SPEED;
      vy = (vy / speed) * MAX_SPEED;
    }
    return { vx, vy };
  };

  const run = (launch: { vx: number; vy: number }) => {
    const start = store.getRect(id);
    if (start === undefined) return;
    let x = start.x;
    let y = start.y;
    let vx = launch.vx;
    let vy = launch.vy;
    let last = performance.now();
    let lastDirX = Math.sign(vx);
    let lastDirY = Math.sign(vy);

    const land = () => {
      raf = 0;
      const rect = store.getRect(id);
      squash(squashTarget(getFrame()), lastDirX, lastDirY, 0.04);
      if (rect !== undefined) hooks.onSettle?.(rect);
    };

    const tick = (now: number) => {
      const snapshot = store.getSnapshot();
      const win = snapshot.windows[id];
      if (win === undefined || win.stage !== "normal" || snapshot.gesture !== null) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const speed = Math.hypot(vx, vy);
      const friction = BASE_FRICTION + (1 - Math.min(1, speed / 250)) * 7;
      const decay = Math.exp(-friction * dt);
      vx *= decay;
      vy *= decay;
      x += vx * dt;
      y += vy * dt;
      const size = store.getRect(id);
      if (size === undefined) {
        raf = 0;
        return;
      }
      const maxX = Math.max(0, snapshot.bounds.width - size.width);
      const maxY = Math.max(0, snapshot.bounds.height - size.height);
      let hitX = 0;
      let hitY = 0;
      if (x < 0) {
        x = 0;
        if (vx < 0) {
          hitX = vx;
          vx = -vx * RESTITUTION;
        }
      } else if (x > maxX) {
        x = maxX;
        if (vx > 0) {
          hitX = vx;
          vx = -vx * RESTITUTION;
        }
      }
      if (y < 0) {
        y = 0;
        if (vy < 0) {
          hitY = vy;
          vy = -vy * RESTITUTION;
        }
      } else if (y > maxY) {
        y = maxY;
        if (vy > 0) {
          hitY = vy;
          vy = -vy * RESTITUTION;
        }
      }
      if (Math.abs(vx) > 1) lastDirX = Math.sign(vx);
      if (Math.abs(vy) > 1) lastDirY = Math.sign(vy);

      own = true;
      try {
        store.moveTo(id, { x, y });
      } finally {
        own = false;
      }
      const live = store.getRect(id);
      if (live !== undefined) hooks.onMove?.(live, vx, vy);

      const impact = Math.max(Math.abs(hitX), Math.abs(hitY));
      if (impact > 90) {
        const amount = clamp(0.02 + impact / 40000, 0.025, 0.05);
        squash(
          squashTarget(getFrame()),
          Math.abs(hitX) >= Math.abs(hitY) ? Math.sign(hitX) : 0,
          Math.abs(hitY) > Math.abs(hitX) ? Math.sign(hitY) : 0,
          amount,
        );
      }

      if (Math.hypot(vx, vy) < STOP_BELOW) {
        land();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const rectChangeEnd = (_rect: Rect) => {
    if (own) return;
    if (dragging()) return;
    setLean(0);
    if (!motionEnabled()) {
      samples = [];
      return;
    }
    const launch = launchVelocity();
    if (launch === null) return;
    stop();
    // The stage is read on the next frame, after a drop on a snap zone has landed.
    raf = requestAnimationFrame(() => {
      raf = 0;
      const win = store.getSnapshot().windows[id];
      if (win === undefined || win.stage !== "normal" || store.getSnapshot().gesture !== null)
        return;
      run(launch);
    });
  };

  return { rectChange, rectChangeEnd, cancel: stop, dispose: stop };
}

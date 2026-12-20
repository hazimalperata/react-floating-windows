import type { WindowManagerStore } from "react-floating-windows";
import { motionEnabled } from "../useMotionEnabled";

/** The inner wrapper of each open window, the element the open and close motion runs on. */
const inners = new Map<string, HTMLElement>();

export function registerInner(id: string, element: HTMLElement | null): void {
  if (element) inners.set(id, element);
  else inners.delete(id);
}

/**
 * Writes where the window's dock button sits relative to the window, as two CSS variables on the
 * inner wrapper: the open and close motion scales from that point. The frame itself is never
 * touched (the library owns its transform).
 */
export function placeOrigin(store: WindowManagerStore, id: string): void {
  const inner = inners.get(id);
  const dock = document.querySelector<HTMLElement>(`[data-dock="${id}"]`);
  const surface = inner?.parentElement?.parentElement;
  const rect = store.getRect(id);
  if (!inner || !dock || !surface || !rect) return;
  const d = dock.getBoundingClientRect();
  const s = surface.getBoundingClientRect();
  inner.style.setProperty("--ox", `${Math.round(d.left + d.width / 2 - s.left - rect.x)}px`);
  inner.style.setProperty("--oy", `${Math.round(d.top + d.height / 2 - s.top - rect.y)}px`);
}

/** Plays the exit motion (160 ms close, 180 ms minimize), then does the real change. */
export function exitThen(store: WindowManagerStore, id: string, kind: "close" | "minimize"): void {
  const inner = inners.get(id);
  const run = () => {
    if (kind === "close") store.close(id);
    else store.minimize(id);
    // The minimized frame is only hidden, not unmounted: clear the exit state once it is.
    requestAnimationFrame(() => requestAnimationFrame(() => inner?.removeAttribute("data-exit")));
  };
  if (!inner || !motionEnabled()) {
    run();
    return;
  }
  if (inner.hasAttribute("data-exit")) return;
  placeOrigin(store, id);
  inner.setAttribute("data-exit", kind);
  window.setTimeout(run, kind === "close" ? 160 : 180);
}

/** Opens, restores or focuses a window from the dock, with the open motion from its icon. */
export function openFromDock(store: WindowManagerStore, id: string): void {
  const win = store.getSnapshot().windows[id];
  if (!win) return;
  if (!win.open) {
    placeOrigin(store, id);
    store.open(id);
  } else if (win.stage === "minimized") {
    placeOrigin(store, id);
    store.restore(id);
  } else if (store.getSnapshot().activeId === id) {
    exitThen(store, id, "minimize");
  } else {
    store.activate(id);
  }
}

/** Phone: one window at a time, maximized through the library. */
export function showOnPhone(store: WindowManagerStore, id: string): void {
  const snapshot = store.getSnapshot();
  for (const other of snapshot.ids) {
    if (other === id || other === "dragme") continue;
    const win = snapshot.windows[other];
    if (win && win.open && win.stage !== "minimized") store.minimize(other);
  }
  const win = store.getSnapshot().windows[id];
  if (!win) return;
  if (!win.open) store.open(id);
  else if (win.stage === "minimized") store.restore(id);
  else store.activate(id);
  if (store.getSnapshot().windows[id]?.stage !== "maximized") store.maximize(id);
}

let readyAt = 0;

/** Called when the boot sequence hands over to the desk. */
export function markReady(): void {
  readyAt = Date.now();
}

/** True for the moment after boot, while the first windows open with their stagger. */
export function isBooting(): boolean {
  return Date.now() - readyAt < 400;
}

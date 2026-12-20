import { useSyncExternalStore } from "react";
import type { Rect } from "react-floating-windows";

/**
 * Everything here lives outside React on purpose. A drag reports its rectangle about sixty
 * times a second; the numbers in the code are plain text nodes that this module writes
 * directly, so a gesture never causes a render.
 */

export type LiveKey = "x" | "y" | "w" | "h";

const rects = new Map<string, Rect>();
const spans = new Map<string, Set<HTMLElement>>();
const changing = new Set<string>();
const settleTimers = new Map<string, number>();
const frameListeners = new Set<() => void>();

const KEYS: LiveKey[] = ["x", "y", "w", "h"];
const read = (rect: Rect, key: LiveKey): number =>
  key === "x" ? rect.x : key === "y" ? rect.y : key === "w" ? rect.width : rect.height;
const text = (value: number): string => String(Math.round(value));

function paint(el: HTMLElement, id: string, key: LiveKey, fallback: string) {
  const rect = rects.get(id);
  el.textContent = rect ? text(read(rect, key)) : fallback;
  el.classList.toggle("is-changing", changing.has(id));
}

/** Registers a number node of the code; returns the function that releases it. */
export function bindLive(el: HTMLElement | null, id: string, key: LiveKey, fallback: string) {
  if (!el) return;
  const name = `${id}.${key}`;
  let set = spans.get(name);
  if (!set) spans.set(name, (set = new Set()));
  set.add(el);
  paint(el, id, key, fallback);
  return () => {
    set.delete(el);
  };
}

const ruler: { x: HTMLElement | null; y: HTMLElement | null; active: string | null } = {
  x: null,
  y: null,
  active: null,
};

export function bindRuler(x: HTMLElement | null, y: HTMLElement | null) {
  ruler.x = x;
  ruler.y = y;
}

const drawListeners = new Set<() => void>();
export function onDraw(listener: () => void) {
  drawListeners.add(listener);
  return () => {
    drawListeners.delete(listener);
  };
}
/** Asks the connecting line to draw itself in (the opening uses it). */
export function requestDraw() {
  for (const listener of drawListeners) listener();
}

function moveRuler(rect: Rect) {
  // One pixel wide marks, stretched with a transform: nothing here changes layout.
  ruler.x?.style.setProperty("transform", `translate3d(${rect.x}px, 0, 0) scaleX(${rect.width})`);
  ruler.y?.style.setProperty("transform", `translate3d(0, ${rect.y}px, 0) scaleY(${rect.height})`);
}

/** The window the rulers and the connecting line follow. */
export function setActiveWindow(id: string | null) {
  ruler.active = id;
  const rect = id ? rects.get(id) : undefined;
  if (rect) moveRuler(rect);
  for (const listener of frameListeners) listener();
}

export const getActiveWindow = () => ruler.active;

export function pushRect(id: string, rect: Rect) {
  rects.set(id, rect);
  for (const key of KEYS) {
    const set = spans.get(`${id}.${key}`);
    if (!set) continue;
    const value = text(read(rect, key));
    for (const el of set) if (el.textContent !== value) el.textContent = value;
  }
  if (ruler.active === id) moveRuler(rect);
  for (const listener of frameListeners) listener();
}

export function getRect(id: string): Rect | undefined {
  return rects.get(id);
}

/** Amber while a gesture runs on the window, back to the text colour 300 ms after release. */
export function setChanging(id: string, on: boolean) {
  const pending = settleTimers.get(id);
  if (pending !== undefined) window.clearTimeout(pending);
  const apply = (value: boolean) => {
    ruler.x?.classList.toggle("is-live", value);
    ruler.y?.classList.toggle("is-live", value);
    if (value) changing.add(id);
    else changing.delete(id);
    for (const key of KEYS) {
      const set = spans.get(`${id}.${key}`);
      if (set) for (const el of set) el.classList.toggle("is-changing", value);
    }
  };
  if (on) {
    apply(true);
    settleTimers.delete(id);
  } else {
    settleTimers.set(
      id,
      window.setTimeout(() => {
        apply(false);
        settleTimers.delete(id);
      }, 300),
    );
  }
}

export function onFrame(listener: () => void) {
  frameListeners.add(listener);
  return () => {
    frameListeners.delete(listener);
  };
}

/* ------------------------------------------------------------------ the console of truth */

export type LogEntry = { id: number; kind: "event" | "announce" | "core"; name: string; detail: string };

let entries: readonly LogEntry[] = [];
let nextId = 1;
const logListeners = new Set<() => void>();

export function log(kind: LogEntry["kind"], name: string, detail: string) {
  entries = [{ id: nextId++, kind, name, detail }, ...entries].slice(0, 40);
  for (const listener of logListeners) listener();
}

export function useLog(): readonly LogEntry[] {
  return useSyncExternalStore(
    (listener) => {
      logListeners.add(listener);
      return () => {
        logListeners.delete(listener);
      };
    },
    () => entries,
    () => entries,
  );
}

export const formatRect = (rect: Rect) =>
  `{ x: ${Math.round(rect.x)}, y: ${Math.round(rect.y)}, width: ${Math.round(rect.width)}, height: ${Math.round(rect.height)} }`;

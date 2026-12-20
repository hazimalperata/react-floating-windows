import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const PARAM = "motion";

function forced(): boolean | null {
  // `?motion=off` and `?motion=on` let a prototype be looked at both ways without changing the
  // operating system's setting; the screenshot script uses it for the reduced-motion frame.
  const value = new URLSearchParams(window.location.search).get(PARAM);
  if (value === "off") return false;
  if (value === "on") return true;
  return null;
}

function read(): boolean {
  return forced() ?? !window.matchMedia(QUERY).matches;
}

function subscribe(notify: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

/**
 * The one motion gate of the lab. False when the visitor asked for reduced motion (or the URL
 * says `?motion=off`): then every prototype renders final states, with no pinning, no loops and
 * no scroll-linked scenes. Dragging a window is direct manipulation and is not gated.
 */
export function useMotionEnabled(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

/** The same answer outside React, for code that sets up an animation library once. */
export function motionEnabled(): boolean {
  return typeof window !== "undefined" && read();
}

/**
 * Mirrors the gate onto `<html data-motion="on|off">`, so CSS can gate with
 * `:root[data-motion="on"]` instead of repeating the media query. Call once per page.
 */
export function syncMotionAttribute(): () => void {
  const apply = () => {
    document.documentElement.dataset.motion = read() ? "on" : "off";
  };
  apply();
  return subscribe(apply);
}

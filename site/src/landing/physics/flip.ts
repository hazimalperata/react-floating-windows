import type { Rect, WindowManagerStore } from "react-floating-windows";
import { motionEnabled } from "../useMotionEnabled";
import { squash, squashTarget } from "./squash";

const STAGGER_MS = 60;
const TRAVEL_MS = 260;

/**
 * "Stack them". The library places the frames (`tile` / `cascade`); this measures each frame
 * before, lets the library move it, then plays the difference on the window's inner `body`
 * wrapper as a transform (FLIP), one window after another. The frames themselves are never
 * animated. With motion off the windows are simply placed.
 */
export function arrange(
  store: WindowManagerStore,
  root: HTMLElement | null,
  mode: "tile" | "cascade",
): void {
  const before = new Map<string, Rect>();
  for (const id of store.getSnapshot().order) {
    const rect = store.getRect(id);
    if (rect !== undefined) before.set(id, { ...rect });
  }
  if (mode === "tile") store.tile(10);
  else store.cascade();
  if (root === null || !motionEnabled()) return;

  const order = store.getSnapshot().order;
  order.forEach((id, index) => {
    const from = before.get(id);
    const to = store.getRect(id);
    const frame = root.querySelector<HTMLElement>(`[data-window="${CSS.escape(id)}"]`);
    const body = frame?.querySelector<HTMLElement>(":scope > .squash > .body");
    if (from === undefined || to === undefined || body === null || body === undefined) return;
    if (
      Math.abs(from.x - to.x) < 1 &&
      Math.abs(from.y - to.y) < 1 &&
      Math.abs(from.width - to.width) < 1 &&
      Math.abs(from.height - to.height) < 1
    ) {
      return;
    }
    const delay = index * STAGGER_MS;
    const scaleX = from.width / Math.max(1, to.width);
    const scaleY = from.height / Math.max(1, to.height);
    body.animate(
      [
        {
          transformOrigin: "0 0",
          transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${scaleX}, ${scaleY})`,
        },
        { transformOrigin: "0 0", transform: "translate(0, 0) scale(1, 1)" },
      ],
      { duration: TRAVEL_MS, delay, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" },
    );
    window.setTimeout(
      () => squash(squashTarget(frame ?? null), 0, 1, 0.04),
      delay + TRAVEL_MS - 40,
    );
  });
}

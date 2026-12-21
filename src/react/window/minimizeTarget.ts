import type { Rect } from "../../core";
import { surfaceMapping } from "./surfaceMapping";

export type TargetTransform = { x: number; y: number; scaleX: number; scaleY: number };

/**
 * The translate and scale that put a frame showing `rect` onto the last usable candidate. They
 * apply before the frame's own `transform`, so with `transform-origin: 0 0` a point `p` of the
 * frame lands at `t + s * (w + p)` (`w` is the frame's position): `x` is the target's left in
 * surface coordinates minus `scaleX * rect.x`. A candidate that is detached or has no size (a
 * hidden button) is skipped, and the one added last is tried first.
 */
export function targetTransform(
  candidates: readonly HTMLElement[] | undefined,
  surface: HTMLElement,
  rect: Rect,
): TargetTransform | null {
  if (candidates === undefined || rect.width <= 0 || rect.height <= 0) return null;
  for (let i = candidates.length - 1; i >= 0; i--) {
    const candidate = candidates[i]!;
    if (!candidate.isConnected) continue;
    const box = candidate.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const mapping = surfaceMapping(surface);
    const at = mapping.toSurface(box.left, box.top);
    const scaleX = box.width / mapping.scaleX / rect.width;
    const scaleY = box.height / mapping.scaleY / rect.height;
    return { x: at.x - scaleX * rect.x, y: at.y - scaleY * rect.y, scaleX, scaleY };
  }
  return null;
}

/** Writes the four `--window-target-*` variables; `null` removes them. */
export function writeTarget(node: HTMLElement, target: TargetTransform | null): void {
  const names = ["x", "y", "scale-x", "scale-y"];
  if (target === null) {
    for (const name of names) node.style.removeProperty(`--window-target-${name}`);
    return;
  }
  node.style.setProperty("--window-target-x", `${target.x}px`);
  node.style.setProperty("--window-target-y", `${target.y}px`);
  node.style.setProperty("--window-target-scale-x", String(target.scaleX));
  node.style.setProperty("--window-target-scale-y", String(target.scaleY));
}

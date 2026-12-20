import { motionEnabled } from "../../useMotionEnabled";

/**
 * A damped spring written out as a CSS `linear()` easing: one small overshoot, settled in about
 * 220 ms. Built once, from the closed-form solution of an under-damped oscillator.
 */
function buildSpring(): string {
  const zeta = 0.63;
  const omega = 28;
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  const lean = zeta / Math.sqrt(1 - zeta * zeta);
  const points: string[] = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 0.22;
    const value =
      i === steps
        ? 1
        : 1 - Math.exp(-zeta * omega * t) * (Math.cos(damped * t) + lean * Math.sin(damped * t));
    points.push(value.toFixed(4));
  }
  return `linear(${points.join(", ")})`;
}

export const SPRING = buildSpring();
export const SPRING_MS = 220;

const running = new WeakMap<Element, Animation>();

/**
 * Squashes `el` along the direction of travel and lets it spring back. `dx` and `dy` are the
 * direction the window was moving (they only decide the axis and the side), `amount` is the
 * fraction squashed (0.04 is the page's default). Does nothing when motion is off.
 */
export function squash(el: Element | null, dx: number, dy: number, amount = 0.04): void {
  if (el === null || !motionEnabled() || typeof el.animate !== "function") return;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const sx = horizontal ? 1 - amount : 1 + amount * 0.6;
  const sy = horizontal ? 1 + amount * 0.6 : 1 - amount;
  const originX = horizontal ? (dx >= 0 ? "100%" : "0%") : "50%";
  const originY = horizontal ? "50%" : dy >= 0 ? "100%" : "0%";
  const origin = `${originX} ${originY}`;
  running.get(el)?.cancel();
  const animation = el.animate(
    [
      { transform: `scale(${sx}, ${sy})`, transformOrigin: origin },
      { transform: "scale(1, 1)", transformOrigin: origin },
    ],
    { duration: SPRING_MS, easing: SPRING },
  );
  running.set(el, animation);
  animation.onfinish = () => {
    if (running.get(el) === animation) running.delete(el);
  };
}

/** The wrapper of a frame that takes the squash. */
export function squashTarget(frame: Element | null): Element | null {
  return frame?.querySelector(":scope > .squash") ?? null;
}

import type { Rect } from "react-floating-windows";
import { motionEnabled } from "../useMotionEnabled";

/**
 * "Shapes that react": large flat shapes on the hero mat that are nudged away when a window
 * passes over them and spring back. Transform only. The loop runs while a shape is displaced
 * and stops when everything is at rest. The shapes never take pointer events.
 */

type Shape = {
  el: HTMLElement;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
};

// Softer and less damped than a settle needs: the shape swings out and wobbles back, so the nudge
// reads at a glance.
const STIFFNESS = 105;
const DAMPING = 9;

/** A window this close to a shape (in radii) already pushes it, so it moves before contact. */
const REACH = 1.3;

export type ShapeField = {
  add: (el: HTMLElement) => () => void;
  nudge: (rect: Rect, vx: number, vy: number) => void;
};

export function createShapeField(): ShapeField {
  const shapes = new Set<Shape>();
  let raf = 0;
  let last = 0;

  const step = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    let moving = false;
    for (const shape of shapes) {
      const ax = -STIFFNESS * shape.ox - DAMPING * shape.vx;
      const ay = -STIFFNESS * shape.oy - DAMPING * shape.vy;
      shape.vx += ax * dt;
      shape.vy += ay * dt;
      shape.ox += shape.vx * dt;
      shape.oy += shape.vy * dt;
      const resting =
        Math.abs(shape.ox) < 0.05 &&
        Math.abs(shape.oy) < 0.05 &&
        Math.abs(shape.vx) < 0.5 &&
        Math.abs(shape.vy) < 0.5;
      if (resting) {
        shape.ox = shape.oy = shape.vx = shape.vy = 0;
        shape.el.style.transform = "";
      } else {
        moving = true;
        shape.el.style.transform = `translate3d(${shape.ox.toFixed(2)}px, ${shape.oy.toFixed(2)}px, 0)`;
      }
    }
    raf = moving && !document.hidden ? requestAnimationFrame(step) : 0;
  };

  const wake = () => {
    if (raf === 0) {
      last = performance.now();
      raf = requestAnimationFrame(step);
    }
  };

  return {
    add(el) {
      const shape: Shape = { el, ox: 0, oy: 0, vx: 0, vy: 0 };
      shapes.add(shape);
      return () => {
        shapes.delete(shape);
        el.style.transform = "";
      };
    },
    nudge(rect, vx, vy) {
      if (!motionEnabled() || window.matchMedia("(max-width: 700px)").matches) return;
      let touched = false;
      for (const shape of shapes) {
        const w = shape.el.offsetWidth;
        const h = shape.el.offsetHeight;
        const cx = shape.el.offsetLeft + w / 2;
        const cy = shape.el.offsetTop + h / 2;
        const radius = Math.min(w, h) / 2;
        const nearX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
        const nearY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
        let dx = cx - nearX;
        let dy = cy - nearY;
        let distance = Math.hypot(dx, dy);
        if (distance >= radius * REACH) continue;
        if (distance < 1) {
          // The window's edge is inside the shape's centre: push along the window's travel.
          const speed = Math.hypot(vx, vy) || 1;
          dx = vx / speed;
          dy = vy / speed;
          distance = 1;
        } else {
          dx /= distance;
          dy /= distance;
        }
        const overlap = (radius * REACH - distance) / (radius * REACH);
        const push = 150 * overlap + Math.min(90, Math.hypot(vx, vy) * 0.06);
        shape.vx = Math.max(-640, Math.min(640, shape.vx + dx * push * 0.9));
        shape.vy = Math.max(-640, Math.min(640, shape.vy + dy * push * 0.9));
        touched = true;
      }
      if (touched) wake();
    },
  };
}

import { useEffect, useRef } from "react";
import { useMotionEnabled } from "../useMotionEnabled";

const TEXTY = "h1, p, a, button, input, textarea, code, li, .install, .plate, .hero__hint";

/**
 * A thin blue cross with an `x · y` readout that follows the pointer over the hero desk. One
 * pointermove listener, transform only, hidden over text, inputs and windows, never blocking.
 */
export function Crosshair({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const enabled = useMotionEnabled();
  const cross = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const area = target.current?.parentElement;
    const node = cross.current;
    const label = text.current;
    if (!enabled || !area || !node || !label) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let raf = 0;
    let px = 0;
    let py = 0;
    let visible = false;

    const paint = () => {
      raf = 0;
      node.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      label.textContent = `${String(Math.round(px)).padStart(4, "0")} · ${String(Math.round(py)).padStart(4, "0")}`;
    };
    const show = (on: boolean) => {
      if (on === visible) return;
      visible = on;
      node.style.opacity = on ? "1" : "0";
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = (target.current ?? area).getBoundingClientRect();
      const el = event.target as Element | null;
      if (event.clientY < box.top || (el && el.closest(TEXTY))) {
        show(false);
        return;
      }
      px = event.clientX - box.left;
      py = event.clientY - box.top;
      show(true);
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const leave = () => show(false);

    area.addEventListener("pointermove", move, { passive: true });
    area.addEventListener("pointerleave", leave);
    return () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled, target]);

  if (!enabled) return null;
  return (
    <div className="xhair" ref={cross} aria-hidden="true">
      <i />
      <i />
      <span ref={text} className="mono" />
    </div>
  );
}

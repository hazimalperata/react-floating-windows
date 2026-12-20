import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { getActiveWindow, onDraw, onFrame } from "./bus";

/**
 * A thin phosphor line from the line of code that declares the active window to that window's
 * title bar. Only the path's `d` attribute is written, from the frame's own rectangle, in a
 * single animation frame per change.
 */
export function Connector({ enabled, tick }: { enabled: boolean; tick: unknown }) {
  const path = useRef<SVGPathElement>(null);

  useEffect(() => {
    const el = path.current;
    if (!el || !enabled) {
      el?.setAttribute("d", "");
      return;
    }
    let frame = 0;
    const draw = () => {
      frame = 0;
      const id = getActiveWindow();
      const shell = document.querySelector<HTMLElement>('.desk-shell[data-tag="a"][data-visible]');
      const text = id ? document.querySelector<HTMLElement>(`.editor [data-decl="${id}"] .code-text`) : null;
      const scroller = text?.closest<HTMLElement>(".editor-scroll");
      const win = id && shell ? shell.querySelector<HTMLElement>(`[data-window="${id}"]`) ?? document.querySelector<HTMLElement>(`[data-window="${id}"]`) : null;
      if (!text || !win || !scroller || !shell) {
        el.setAttribute("d", "");
        return;
      }
      const a = text.getBoundingClientRect();
      const b = win.getBoundingClientRect();
      const s = scroller.getBoundingClientRect();
      const bounds = shell.getBoundingClientRect();
      if (a.top < s.top || a.bottom > s.bottom || b.width === 0) {
        el.setAttribute("d", "");
        return;
      }
      const x1 = Math.min(a.right + 10, s.right - 8);
      const y1 = a.top + a.height / 2;
      const x2 = b.left - 2;
      const y2 = b.top + 16;
      const xm = Math.max(x1 + 6, Math.min(x2 - 6, bounds.left - 10));
      el.setAttribute("d", `M${x1} ${y1} H${xm} V${y2} H${x2}`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    schedule();
    const off = onFrame(schedule);
    const offDraw = onDraw(() => {
      schedule();
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          gsap.fromTo(el, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }),
        ),
      );
    });
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    const mutations = new MutationObserver(schedule);
    const left = document.querySelector(".left");
    if (left) mutations.observe(left, { childList: true, subtree: true });
    void document.fonts.ready.then(schedule);
    return () => {
      off();
      offDraw();
      gsap.killTweensOf(el);
      window.removeEventListener("scroll", schedule, true);
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [enabled, tick]);

  return (
    <svg className="connector" aria-hidden="true" focusable="false">
      <defs>
        <marker id="cap" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="6" markerHeight="6">
          <rect width="6" height="6" fill="#B6F36A" />
        </marker>
      </defs>
      <path ref={path} d="" pathLength={1} strokeDasharray="1" fill="none" stroke="#B6F36A" strokeWidth="1" markerStart="url(#cap)" markerEnd="url(#cap)" />
    </svg>
  );
}

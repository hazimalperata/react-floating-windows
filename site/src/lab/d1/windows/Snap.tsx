import { useEffect, useRef } from "react";
import { useWindowManager } from "react-floating-windows";
import { NUMBERS } from "../../facts";

/** The layout, as the store reports it, rewritten as windows move (also while one is dragged). */
function LayoutJson() {
  const store = useWindowManager();
  const out = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let frame = 0;
    const render = () => {
      frame = 0;
      const layout = store.getLayout();
      const gesture = store.getSnapshot().gesture;
      const windows: Record<string, unknown> = {};
      for (const [id, entry] of Object.entries(layout.windows)) {
        if (!entry.open) continue;
        const live = gesture?.id === id ? store.getRect(id) : undefined;
        const rect = live ?? entry.rect;
        windows[id] = {
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
          stage: entry.stage,
          zone: entry.zone,
        };
      }
      if (out.current) {
        out.current.textContent = JSON.stringify({ activeId: layout.activeId, order: layout.order, windows }, null, 2);
      }
      if (gesture !== null) schedule();
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(render);
    };
    render();
    const unsubscribe = store.subscribe(schedule);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [store]);

  return <pre ref={out} className="json" tabIndex={0} aria-label="The desk's layout as JSON" />;
}

/** A small map of the drop zones. Decorative: the words beside it say the same. */
function ZoneMap() {
  return (
    <svg className="zonemap" viewBox="0 0 120 80" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="118" height="78" fill="var(--surface)" stroke="currentColor" strokeWidth="1.5" />
      <path d="M60 1v78M1 40h118" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
      <rect x="1" y="1" width="59" height="39" fill="var(--sun)" opacity="0.55" />
      <text x="30" y="24" textAnchor="middle" fontSize="8" fontFamily="var(--px)" fill="currentColor">
        quarter
      </text>
      <text x="90" y="62" textAnchor="middle" fontSize="8" fontFamily="var(--px)" fill="currentColor">
        quarter
      </text>
      <text x="30" y="62" textAnchor="middle" fontSize="8" fontFamily="var(--px)" fill="currentColor">
        half
      </text>
    </svg>
  );
}

export function Snap() {
  return (
    <div className="snap">
      <h2 className="sec-h">Snap and layout</h2>
      <div className="snap-top">
        <ZoneMap />
        <p className="lede">
          Drag any window to a screen edge or corner: halves, quarters, and maximize at the top. A
          preview shows where it will land. Snapping starts within {NUMBERS.snapThresholdPx} px.
        </p>
      </div>
      <p className="persist-line">
        <strong>Reload the page. Everything stays where you left it.</strong> This desk uses one
        prop, <code>persist</code>, and restores before the first paint.
      </p>
      <p className="hooks-cap">The layout, live (open windows)</p>
      <LayoutJson />
    </div>
  );
}

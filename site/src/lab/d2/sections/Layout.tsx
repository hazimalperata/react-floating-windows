import { useEffect, useRef, useState } from "react";
import { WindowManager, useWindowManager, type Layout as LayoutData } from "react-floating-windows";
import { NUMBERS } from "../../facts";
import { PHONE } from "../Hero";
import { Plate } from "../Plate";
import { Sec } from "../Sec";

const KEY = "rfw-lab:blueprint:desk";

const DEFAULTS = PHONE
  ? { a: { x: 24, y: 70, w: 190, h: 120 }, b: { x: 150, y: 250, w: 200, h: 120 } }
  : { a: { x: 60, y: 90, w: 250, h: 170 }, b: { x: 260, y: 290, w: 260, h: 160 } };

/** Watches the manager: draws the zone labels' state and stamps SNAPPED when a window lands. */
function SnapWatch({ boundary, stamp }: { boundary: React.RefObject<HTMLElement | null>; stamp: React.RefObject<HTMLDivElement | null> }) {
  const store = useWindowManager();
  useEffect(() => {
    const stages = new Map<string, string>();
    let last = "";
    return store.subscribe(() => {
      const state = store.getSnapshot();
      const target = state.gesture?.dropTarget ?? "";
      if (target !== last) {
        last = target;
        if (boundary.current) boundary.current.dataset.target = target;
      }
      for (const [id, win] of Object.entries(state.windows)) {
        const before = stages.get(id);
        stages.set(id, win.stage);
        if (before !== undefined && before !== "snapped" && win.stage === "snapped" && stamp.current) {
          const rect = store.getRect(id);
          const el = stamp.current;
          if (rect) el.style.transform = `translate3d(${rect.x + rect.width - 118}px, ${rect.y + 40}px, 0)`;
          el.removeAttribute("data-on");
          void el.offsetWidth;
          el.setAttribute("data-on", "");
        }
      }
    });
  }, [store, boundary, stamp]);
  return null;
}

/** The live layout as a schedule, from the committed layout only. */
function Schedule() {
  const store = useWindowManager();
  const [layout, setLayout] = useState<LayoutData | null>(null);
  useEffect(() => {
    let last = "";
    const read = () => {
      const next = store.getLayout();
      const json = JSON.stringify(next);
      if (json !== last) {
        last = json;
        setLayout(next);
      }
    };
    read();
    return store.subscribe(read);
  }, [store]);

  const reset = () => {
    const base = store.getLayout();
    const rect = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x, y: r.y, width: r.w, height: r.h });
    const entry = (r: { x: number; y: number; w: number; h: number }) => ({
      open: true,
      rect: rect(r),
      stage: "normal" as const,
      zone: null,
      restoreRect: null,
      prevStage: null,
    });
    store.setLayout({
      version: base.version,
      windows: { "snap-a": entry(DEFAULTS.a), "snap-b": entry(DEFAULTS.b) },
      order: ["snap-a", "snap-b"],
      activeId: null,
    });
  };

  const ids = layout ? Object.keys(layout.windows) : [];
  return (
    <div>
      <table className="sched">
        <caption className="mono">Window schedule: the live layout</caption>
        <thead>
          <tr>
            <th scope="col">Id</th>
            <th scope="col">X</th>
            <th scope="col">Y</th>
            <th scope="col">W</th>
            <th scope="col">H</th>
            <th scope="col">Stage</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const win = layout!.windows[id]!;
            return (
              <tr key={id}>
                <th scope="row">{id}</th>
                <td className="n">{Math.round(win.rect.x)}</td>
                <td className="n">{Math.round(win.rect.y)}</td>
                <td className="n">{Math.round(win.rect.width)}</td>
                <td className="n">{Math.round(win.rect.height)}</td>
                <td>{win.stage}{win.zone ? ` · ${win.zone}` : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="layout__actions">
        <button type="button" className="cmd" onClick={reset}>
          Reset
        </button>
      </div>
      <p className="layout__note">
        This desk saves itself with one prop. Rearrange the plates, reload the page, and they come back.
        Snapping uses a threshold of {NUMBERS.snapThresholdPx} px.
      </p>
    </div>
  );
}

export function Layout() {
  const boundary = useRef<HTMLElement>(null);
  const stamp = useRef<HTMLDivElement>(null);
  return (
    <Sec
      n={5}
      title="Snap and layout"
      lede="Drag a plate to an edge or a corner. The dashed construction lines are the drop zones: the one you are in turns orange and the preview fills it."
    >
      <WindowManager.Root snap={{ zones: true, edges: true, windows: true }} persist={{ key: KEY }}>
        <div className="layout">
          <div className="stage">
            <WindowManager.Boundary className="desk dims-active snap__boundary" ref={boundary}>
              <div className="constr" aria-hidden="true">
                <i className="constr__box constr__box--l" />
                <i className="constr__box constr__box--r" />
                <i className="constr__box constr__box--q" />
                <i className="constr__box constr__box--q2" />
                <i className="constr__box constr__box--q3" />
                <i className="constr__box constr__box--q4" />
                <i className="constr__max" />
                <span className="z-max">MAX</span>
                <span className="z-l">1/2</span>
                <span className="z-r">1/2</span>
                <span className="z-tl">1/4</span>
                <span className="z-tr">1/4</span>
                <span className="z-bl">1/4</span>
                <span className="z-br">1/4</span>
              </div>
              <WindowManager.SnapPreview className="hatch" />
              <div className="stamp" ref={stamp} aria-hidden="true">
                <span>SNAPPED</span>
              </div>
            </WindowManager.Boundary>
            <Plate id="snap-a" title="Plate A" x={DEFAULTS.a.x} y={DEFAULTS.a.y} w={DEFAULTS.a.w} h={DEFAULTS.a.h} minW={150} minH={90}>
              <p>Drag me to an edge.</p>
            </Plate>
            <Plate id="snap-b" title="Plate B" x={DEFAULTS.b.x} y={DEFAULTS.b.y} w={DEFAULTS.b.w} h={DEFAULTS.b.h} minW={150} minH={90} order={1}>
              <p>Or to a corner.</p>
            </Plate>
            <SnapWatch boundary={boundary} stamp={stamp} />
          </div>
          <Schedule />
        </div>
      </WindowManager.Root>
    </Sec>
  );
}

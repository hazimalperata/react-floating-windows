import { useEffect, useLayoutEffect, useRef } from "react";
import { useWindowManager } from "react-floating-windows";

export type Pair = {
  /** Selector of the origin (a badge or chip), inside the wrapper. */
  from: string;
  /** Selector of the target (a marker on a window part), inside the wrapper. */
  to: string;
  /** Which side of the origin the line leaves from. */
  side?: "left" | "right";
};

type Props = {
  wrap: React.RefObject<HTMLElement | null>;
  pairs: Pair[];
  /** Window ids whose movement moves the markers. */
  ids: string[];
  /** Anything that changes where markers are without a window moving (a skin switch). */
  version?: string | number;
};

/**
 * Leader lines drawn from a label to a part of a live window. They are redrawn from a single
 * requestAnimationFrame after a window's rectangle changes, writing the `d` attribute directly:
 * no React render while a window moves. Must be rendered inside a `WindowManager.Root`.
 */
export function Leaders({ wrap, pairs, ids, version }: Props) {
  const store = useWindowManager();
  const svg = useRef<SVGSVGElement>(null);
  const raf = useRef(0);
  const pairsRef = useRef(pairs);
  pairsRef.current = pairs;

  const draw = useRef(() => {});
  draw.current = () => {
    const root = wrap.current;
    const canvas = svg.current;
    if (!root || !canvas) return;
    const box = root.getBoundingClientRect();
    const paths = canvas.querySelectorAll("path");
    const dots = canvas.querySelectorAll("circle");
    pairsRef.current.forEach((pair, index) => {
      const a = root.querySelector(pair.from);
      const b = root.querySelector(pair.to);
      const path = paths[index];
      const dot = dots[index];
      if (!a || !b || !path || !dot) {
        path?.setAttribute("d", "");
        return;
      }
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const dir = pair.side === "right" ? 1 : -1;
      const x1 = (dir > 0 ? ra.right : ra.left) - box.left;
      const y1 = ra.top + ra.height / 2 - box.top;
      const x2 = rb.left + rb.width / 2 - box.left;
      const y2 = rb.top + rb.height / 2 - box.top;
      const shoulder = x1 + dir * 14;
      path.setAttribute("d", `M${x1} ${y1}H${shoulder}L${x2} ${y2}`);
      dot.setAttribute("cx", String(x1));
      dot.setAttribute("cy", String(y1));
    });
  };

  const schedule = useRef(() => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      draw.current();
    });
  });

  useEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const again = schedule.current;
    const offs = ids.map((id) => store.subscribeRect(id, again));
    const observer = new ResizeObserver(again);
    observer.observe(root);
    window.addEventListener("resize", again);
    void document.fonts?.ready.then(again);
    again();
    return () => {
      offs.forEach((off) => off());
      observer.disconnect();
      window.removeEventListener("resize", again);
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [store, ids, wrap]);

  useLayoutEffect(() => {
    schedule.current();
    // the windows mount after hydration: draw once more when they exist
    const t = window.setTimeout(() => schedule.current(), 120);
    return () => window.clearTimeout(t);
  }, [version]);

  return (
    <svg className="leaders" ref={svg} aria-hidden="true" focusable="false">
      {pairs.map((pair) => (
        <g key={pair.from + pair.to}>
          <path d="" />
          <circle r="2.5" />
        </g>
      ))}
    </svg>
  );
}

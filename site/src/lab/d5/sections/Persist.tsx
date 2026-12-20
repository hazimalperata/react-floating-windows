import { useEffect, useMemo, useRef, useState } from "react";
import { useWindowManager } from "react-floating-windows";
import { SNIPPETS } from "../../facts";
import { Mat, MatReset } from "../mat/Mat";
import type { WinSpec } from "../mat/types";
import { Code } from "../ui/Code";

const WINDOWS: WinSpec[] = [
  {
    id: "keep-a",
    title: "Red",
    tone: "red",
    place: { x: 30, y: 30, w: 210, h: 130 },
    phone: { x: 14, y: 20, w: 170, h: 110 },
    min: { w: 120, h: 90 },
    body: <p className="content__small">Move me. Then reload.</p>,
  },
  {
    id: "keep-b",
    title: "Blue",
    tone: "blue",
    place: { x: 300, y: 110, w: 210, h: 130 },
    phone: { x: 140, y: 150, w: 170, h: 110 },
    min: { w: 120, h: 90 },
    body: <p className="content__small">I come back too.</p>,
  },
  {
    id: "keep-c",
    title: "Yellow",
    tone: "yellow",
    place: { x: 130, y: 270, w: 210, h: 120 },
    phone: false,
    min: { w: 120, h: 90 },
    body: <p className="content__small">Size counts as well.</p>,
  },
];

/** The live layout of the manager, as `getLayout()` returns it, redrawn at most every 120 ms. */
function LayoutJson() {
  const store = useWindowManager();
  const [json, setJson] = useState("");
  const timer = useRef(0);
  useEffect(() => {
    const write = () => {
      timer.current = 0;
      setJson(JSON.stringify(store.getLayout(), null, 2));
    };
    const schedule = () => {
      if (timer.current === 0) timer.current = window.setTimeout(write, 120);
    };
    write();
    const unsubscribe = store.subscribe(schedule);
    return () => {
      unsubscribe();
      window.clearTimeout(timer.current);
    };
  }, [store]);
  return <Code code={json} label="Live layout JSON" className="code--layout" />;
}

export function Persist() {
  const windows = useMemo(() => WINDOWS, []);
  return (
    <div className="persist">
        <Mat
          label="Saved layout play mat with live windows"
          floor="paper"
          size="short"
          windows={windows}
          snap={{ zones: true, edges: true }}
          persistKey="rfw-lab5:layout"
          tools={
            <div className="mat-tools">
              <p className="honest-throw">The layout is saved in this browser and restored before the first paint.</p>
              <MatReset windows={windows} label="Reset" />
            </div>
          }
          aside={
            <div className="persist__code">
              <Code code={SNIPPETS.persist} label="Persist snippet" className="code--card" />
              <p className="persist__label">The layout, live:</p>
              <LayoutJson />
            </div>
          }
        />
    </div>
  );
}

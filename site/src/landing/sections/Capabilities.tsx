import { useWindowManager } from "react-floating-windows";
import { CAPABILITIES } from "../facts";
import { Mat, MatReset } from "../mat/Mat";
import { useMat } from "../mat/MatContext";
import type { WinSpec } from "../mat/types";
import { arrange } from "../physics/flip";
import { Zigzag } from "../ui/icons";

function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skeleton" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} style={{ width: `${88 - i * 17}%` }} />
      ))}
    </div>
  );
}

const small = { w: 210, h: 140 };

const WINDOWS: WinSpec[] = [
  {
    id: "cap-notes",
    title: "Notes",
    tone: "red",
    place: { x: 40, y: 36, ...small },
    phone: { x: 12, y: 16, w: 210, h: 120 },
    min: { w: 130, h: 90 },
    body: <Skeleton />,
  },
  {
    id: "cap-files",
    title: "Files",
    tone: "blue",
    place: { x: 330, y: 150, ...small },
    phone: { x: 138, y: 60, w: 205, h: 120 },
    min: { w: 130, h: 90 },
    body: <Skeleton rows={4} />,
  },
  {
    id: "cap-tasks",
    title: "Tasks",
    tone: "yellow",
    place: { x: 640, y: 40, ...small },
    phone: { x: 30, y: 190, w: 205, h: 120 },
    min: { w: 130, h: 90 },
    body: <Skeleton />,
  },
  {
    id: "cap-mail",
    title: "Mail",
    tone: "paper",
    place: { x: 120, y: 290, ...small },
    phone: false,
    min: { w: 130, h: 90 },
    body: <Skeleton rows={2} />,
  },
  {
    id: "cap-music",
    title: "Music",
    tone: "red",
    place: { x: 800, y: 250, ...small },
    phone: false,
    min: { w: 130, h: 90 },
    body: <Skeleton />,
  },
];

/** Two big levers that tile and cascade the real windows of the mat next to them. */
function Levers() {
  const store = useWindowManager();
  const { matRef } = useMat();
  return (
    <div className="levers" role="group" aria-label="Arrange the windows">
      <button
        type="button"
        className="lever lever--tile"
        onClick={() => arrange(store, matRef.current, "tile")}
      >
        <span className="lever__art" aria-hidden="true" />
        <span className="lever__text">Tile</span>
      </button>
      <button
        type="button"
        className="lever lever--cascade"
        onClick={() => arrange(store, matRef.current, "cascade")}
      >
        <span className="lever__art" aria-hidden="true" />
        <span className="lever__text">Cascade</span>
      </button>
      <MatReset windows={WINDOWS} label="Scatter them" />
    </div>
  );
}

const SHOWN = ["Move and resize", "Snap", "Window states", "Layout", "Yours to style"];

export function Capabilities() {
  const groups = CAPABILITIES.filter((group) => SHOWN.includes(group.group));
  return (
    <section className="section" id="what" aria-labelledby="what-title">
      <div className="section__head">
        <p className="kicker kicker--red">What it does</p>
        <h2 id="what-title" className="section__title">
          Stack them. Tile them. Throw them.
        </h2>
        <p className="section__lede">
          Tile and cascade are one call each on the manager. The windows below are real: pull one
          away, then pull the lever.
        </p>
      </div>
      <Mat
        label="Five live windows you can tile and cascade"
        floor="blue"
        windows={WINDOWS}
        snap={{ zones: true, edges: true, windows: true }}
        className="mat-wrap--levers"
        tools={<Levers />}
      />
      <div className="caps">
        {groups.map((group, index) => (
          <div className={`caps__group caps__group--${index % 4}`} key={group.group}>
            <h3>{group.group}</h3>
            <ul>
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
        <div className="caps__deco" aria-hidden="true">
          <Zigzag />
        </div>
      </div>
    </section>
  );
}

import { useWindowManager } from "react-floating-windows";
import { CAPABILITIES } from "../facts";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";


/** TILE and CASCADE: one call each arranges every open window. */
function Arrange() {
  const manager = useWindowManager();
  return (
    <div className="arrange">
      <button type="button" className="huge" onClick={() => manager.tile(12)}>
        Tile
      </button>
      <button type="button" className="huge" onClick={() => manager.cascade()}>
        Cascade
      </button>
    </div>
  );
}

function Sticker({ group }: { group: (typeof CAPABILITIES)[number] }) {
  return (
    <div className="pw__sticker">
      <h3>{group.group}</h3>
      <ul>
        {group.items.slice(0, 3).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** The plate shown through a window here: the next field (tomato) with its giant line. */
function Plate() {
  return <Giant word="Yours" copy />;
}

export function WhatItDoes() {
  const phone = usePhone();
  const layout = CAPABILITIES[4];
  const mask = { plate: <Plate />, plateBg: "var(--tomato)", plateFg: "var(--ink)" } as const;
  return (
    <Desk
      id="what"
      field="cobalt"
      index={2}
      ariaLabelledBy="what-title"
      snap={{ zones: true, edges: true, windows: true }}
      windows={
        <>
          <PosterWindow
            id="what-move"
            title="Move and resize"
            x={phone ? "6%" : "30%"}
            y={phone ? 56 : 70}
            w={phone ? "88%" : 360}
            h={phone ? 230 : 270}
            {...mask}
          >
            <Sticker group={CAPABILITIES[0]} />
          </PosterWindow>
          <PosterWindow
            id="what-snap"
            title="Snap"
            x={phone ? "6%" : "56%"}
            y={phone ? 56 : 130}
            w={phone ? "70%" : 360}
            h={phone ? 230 : 270}
            defaultOpen={!phone}
            {...mask}
          >
            <Sticker group={CAPABILITIES[1]} />
          </PosterWindow>
          <PosterWindow
            id="what-states"
            title="Window states"
            x={phone ? "10%" : "40%"}
            y={phone ? 56 : 340}
            w={phone ? "70%" : 340}
            h={phone ? 230 : 250}
            defaultOpen={!phone}
            {...mask}
          >
            <Sticker group={CAPABILITIES[2]} />
          </PosterWindow>
        </>
      }
    >
      <Giant word="Windows" />
      <div className="what__layout">
        <div className="col">
          <h2 id="what-title">What it does</h2>
          <p>
            Real windows, live on this page. Drag a panel by its title bar to see the colour of
            the next section through it. Then arrange all of them with one call.
          </p>
          <p>
            <strong>{layout.group}</strong>
          </p>
          <ul>
            {layout.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <Arrange />
      </div>
    </Desk>
  );
}

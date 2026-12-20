import { useRef, useState } from "react";
import { WindowManager } from "react-floating-windows";
import { CSS_VARIABLES, DATA_ATTRIBUTES } from "../../facts";
import { Code } from "../Code";
import { Leaders, type Pair } from "../Leaders";
import { Plate } from "../Plate";
import { Sec } from "../Sec";

type Skin = { id: string; name: string; rules: [string, string, string] };

/** These strings are the CSS that is applied to the window: the same text is injected and shown. */
const SKINS: Skin[] = [
  {
    id: "draft",
    name: "Draft",
    rules: [
      `.fin {
  background: #fbf9f4;
  border: 1px solid #16181d;
  box-shadow: 3px 3px 0 rgb(22 24 29 / 0.14);
}`,
      `.fin__bar {
  background: #ece7dc;
  border-bottom: 1px solid #16181d;
}`,
      `.fin[data-dragging] {
  border-color: #ff5b1f;
  box-shadow: 0 0 0 1px #ff5b1f;
}`,
    ],
  },
  {
    id: "ink",
    name: "Ink",
    rules: [
      `.fin {
  color: #f4f1ea;
  background: #16181d;
  border-radius: 8px;
  box-shadow: 0 14px 30px rgb(22 24 29 / 0.35);
}`,
      `.fin__bar {
  background: #0c0d10;
  border-radius: 8px 8px 0 0;
}`,
      `.fin[data-dragging] {
  box-shadow:
    0 0 0 2px #f4f1ea,
    0 20px 44px rgb(22 24 29 / 0.5);
}`,
    ],
  },
  {
    id: "marker",
    name: "Marker",
    rules: [
      `.fin {
  background: #ffe14a;
  border: 3px solid #16181d;
  box-shadow: 6px 6px 0 #16181d;
}`,
      `.fin__bar {
  color: #ffe14a;
  background: #16181d;
}`,
      `.fin[data-dragging] {
  outline: 3px solid #ff5b1f;
  outline-offset: 3px;
}`,
    ],
  },
];

const IDS = ["finish"];
const PAIRS: Pair[] = [1, 2, 3].map((n) => ({ from: `[data-badge="${n}"]`, to: `[data-mark="${n}"]` }));

export function Style() {
  const [skin, setSkin] = useState(SKINS[0]!);
  const wrap = useRef<HTMLDivElement>(null);
  const css = skin.rules.join("\n\n");

  return (
    <Sec
      n={3}
      title="Style it yourself"
      lede="The library ships no styles. One part, three finishes: switch them and read the CSS that is being applied to this window."
    >
      <style>{css}</style>
      <div className="finish" ref={wrap}>
        <div>
          <div className="finish__switch" role="radiogroup" aria-label="Finish">
            {SKINS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={item.id === skin.id}
                className="cmd"
                onClick={() => setSkin(item)}
              >
                {item.name}
              </button>
            ))}
          </div>
          <WindowManager.Root>
            <WindowManager.Boundary className="desk dims-active finish__desk" />
            <Plate
              id="finish"
              title={`Finish: ${skin.name}`}
              x={PHONE_X.x}
              y={PHONE_X.y}
              w={PHONE_X.w}
              h={PHONE_X.h}
              minW={190}
              minH={120}
              className="fin"
              barClassName="fin__bar"
              titleClassName="fin__title"
              bodyClassName="fin__body"
              extra={
                <>
                  <span className="mark-n" data-mark="1" style={{ right: -24, top: 84 }} aria-hidden="true">
                    1
                  </span>
                  <span className="mark-n" data-mark="2" style={{ right: -24, top: 5 }} aria-hidden="true">
                    2
                  </span>
                  <span className="mark-n" data-mark="3" style={{ right: -24, bottom: -10 }} aria-hidden="true">
                    3
                  </span>
                </>
              }
            >
              <p>One window, no styles of its own. Drag me, resize me.</p>
              <p>Everything you see is the CSS on the right.</p>
            </Plate>
            <Leaders wrap={wrap} pairs={PAIRS} ids={IDS} version={skin.id} />
          </WindowManager.Root>
        </div>

        <div>
          <div className="finish__rules">
            {skin.rules.map((rule, index) => (
              <div className="rule-block" key={skin.id + index}>
                <span className="badge" data-badge={index + 1} aria-hidden="true">
                  {index + 1}
                </span>
                <Code code={rule} label={`Rule ${index + 1} of the ${skin.name} finish`} numbered={false} />
              </div>
            ))}
          </div>
        </div>
        <div className="finish__legends">
          <div>
          <p className="legend__label mono">Data attributes the library puts on the DOM</p>
          <ul className="legend">
            {DATA_ATTRIBUTES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          </div>
          <div>
          <p className="legend__label mono">CSS variables on the frame</p>
          <ul className="legend">
            {CSS_VARIABLES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          </div>
        </div>
      </div>
    </Sec>
  );
}

const PHONE_X =
  typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches
    ? { x: 36, y: 90, w: 250, h: 190 }
    : { x: 70, y: 96, w: 300, h: 230 };

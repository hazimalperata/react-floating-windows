import { useRef } from "react";
import { WindowManager } from "react-floating-windows";
import { CAPABILITIES, KEYS } from "../../facts";
import { Leaders, type Pair } from "../Leaders";
import { PHONE } from "../Hero";
import { Plate } from "../Plate";
import { Sec } from "../Sec";

const IDS = ["plate-a", "plate-b"];
const TARGET = ["bar", "bar", "corner", "bar", "frame", "bar"] as const;
const BELOW = new Set([2]);
const PAIRS: Pair[] = KEYS.map((_key, index) => ({
  from: `[data-key="${index}"]`,
  to: `[data-mark="${TARGET[index]}"]`,
  side: "right",
  below: BELOW.has(index),
}));

const a11y = CAPABILITIES.find((group) => group.group === "Keyboard and accessibility")!.items.filter(
  (item) =>
    item.startsWith("Each window") || item.startsWith("Focus returns") || item.startsWith("Every label"),
);

export function Keys() {
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <Sec
      n={4}
      title="Keyboard and accessibility"
      lede="Press Tab until a title bar has focus, then use the keys. The dimension lines jump with every press: keyboard moves are not animated."
    >
      <div className="keys" ref={wrap}>
        <div>
          <ul className="keys__list" aria-label="Keys">
            {KEYS.map((row, index) => (
              <li className="keys__row" key={row.does} data-key={index}>
                <span className="keys__chips">
                  {row.keys.map((key) => (
                    <kbd className="chip" key={key}>
                      {key}
                    </kbd>
                  ))}
                </span>
                <span className="keys__does">{row.does}</span>
              </li>
            ))}
          </ul>
          <div className="sr-notes">
            <h3 className="mono">What screen reader users get</h3>
            <ul>
              {a11y.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <WindowManager.Root snap={{ edges: true, windows: true }}>
          <WindowManager.Boundary className="desk dims-active keys__desk" />
          <Plate
            id="plate-a"
            title="Plate A"
            x={PHONE ? 30 : 56}
            y={PHONE ? 86 : 150}
            w={PHONE ? 250 : 330}
            h={PHONE ? 180 : 220}
            minH={110}
            extra={
              <>
                <span className="mark" data-mark="bar" style={{ left: -5, top: 11 }} aria-hidden="true" />
                <span className="mark" data-mark="frame" style={{ left: -5, top: 110 }} aria-hidden="true" />
                <span className="mark" data-mark="corner" style={{ right: -5, bottom: -5 }} aria-hidden="true" />
              </>
            }
          >
            <p>Focus my title bar and press the arrow keys.</p>
            <p>Shift and arrow keys resize me.</p>
          </Plate>
          <Plate
            id="plate-b"
            title="Plate B"
            x={PHONE ? 140 : 392}
            y={PHONE ? 290 : 70}
            w={PHONE ? 190 : 160}
            h={PHONE ? 100 : 100}
            minH={90}
            minW={130}
            order={1}
          >
            <p>F6 moves focus here and back.</p>
          </Plate>
          <Leaders wrap={wrap} pairs={PAIRS} ids={IDS} />
        </WindowManager.Root>
      </div>
    </Sec>
  );
}

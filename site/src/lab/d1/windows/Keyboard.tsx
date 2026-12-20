import { useEffect, useRef } from "react";
import { useWindow, useWindowManager } from "react-floating-windows";
import { CAPABILITIES, KEYS, NUMBERS } from "../../facts";

/** The window's own rectangle, written straight to the DOM on every change (no re-render). */
function LiveRect() {
  const store = useWindowManager();
  const { id } = useWindow();
  const out = useRef<HTMLOutputElement>(null);

  useEffect(() => {
    const write = (rect: { x: number; y: number; width: number; height: number }) => {
      if (out.current) {
        out.current.textContent = `x ${Math.round(rect.x)}  y ${Math.round(rect.y)}  width ${Math.round(rect.width)}  height ${Math.round(rect.height)}`;
      }
    };
    const rect = store.getRect(id);
    if (rect) write(rect);
    return store.subscribeRect(id, write);
  }, [store, id]);

  return <output ref={out} className="live-rect" aria-label="This window's position and size" />;
}

const a11y = CAPABILITIES.find((group) => group.group === "Keyboard and accessibility");

/** The keys, operable on this very window, with its live rectangle. */
export function Keyboard() {
  return (
    <div className="keyboard">
      <h2 className="sec-h">Keyboard and accessibility</h2>
      <p className="lede">
        Focus my title bar and press an arrow key. Each press moves me {NUMBERS.defaultKeyboardStepPx} px.
      </p>
      <LiveRect />
      <ul className="keys">
        {KEYS.map((row) => (
          <li key={row.does}>
            <span className="caps-row">
              {row.keys.map((key) => (
                <kbd key={key} className="keycap">
                  {key}
                </kbd>
              ))}
            </span>
            <span>{row.does}</span>
          </li>
        ))}
      </ul>
      <h3 className="sub-h">For screen readers and everyone else</h3>
      <ul className="plain">
        {a11y?.items
          .filter((item) => !item.startsWith("Arrow keys") && !item.startsWith("F6"))
          .map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

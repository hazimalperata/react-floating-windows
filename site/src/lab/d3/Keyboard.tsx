import { useState } from "react";
import { CAPABILITIES, KEYS } from "../facts";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";


const CAP_OF_KEY: Record<string, string> = {
  ArrowLeft: "←",
  ArrowUp: "↑",
  ArrowRight: "→",
  ArrowDown: "↓",
  Tab: "Tab",
  Shift: "Shift",
  Enter: "Enter",
  F6: "F6",
  Escape: "Esc",
};

const ACCESSIBILITY = CAPABILITIES[3].items.filter(
  (item) => item.startsWith("Each window") || item.startsWith("Focus returns") || item.startsWith("Every label"),
);

function Cap({ label, pressed }: { label: string; pressed: boolean }) {
  return (
    <kbd className="cap" data-pressed={pressed ? "" : undefined}>
      {label}
    </kbd>
  );
}

export function Keyboard() {
  const phone = usePhone();
  const [pressed, setPressed] = useState<ReadonlySet<string>>(new Set());
  const update = (key: string, down: boolean) => {
    const cap = CAP_OF_KEY[key];
    if (!cap) return;
    setPressed((current) => {
      const next = new Set(current);
      if (down) next.add(cap);
      else next.delete(cap);
      return next;
    });
  };
  return (
    <Desk
      id="keys"
      field="paper"
      index={4}
      ariaLabelledBy="keys-title"
      snap={{ edges: true, windows: true }}
      windows={
        <PosterWindow
          id="keys"
          title="Move me with the keys"
          x={phone ? "6%" : "66%"}
          y={phone ? 56 : 250}
          w={phone ? "88%" : 400}
          h={phone ? 220 : 270}
          plate={<Giant word="No mouse" copy />}
          frameProps={{
            onKeyDown: (event) => update(event.key, true),
            onKeyUp: (event) => update(event.key, false),
            onBlur: () => setPressed(new Set()),
          }}
        >
          <div className="pw__sticker">
            <h3>Focus the title bar</h3>
            <p>
              Press the arrow keys to move this window. Hold Shift to resize it. Enter maximizes.
            </p>
          </div>
        </PosterWindow>
      }
    >
      <Giant word="No mouse" />
      <div className="keys__grid">
        <div className="col">
          <h2 id="keys-title">Keyboard and accessibility</h2>
          <p>Every window answers to the keyboard. Try it on the window to the right.</p>
          <button
            type="button"
            className="chip"
            onClick={() =>
              document.querySelector<HTMLElement>('[data-window="keys"] .pw__bar')?.focus()
            }
          >
            Focus the window
          </button>
          <ul className="keys__a11y">
            {ACCESSIBILITY.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <ul className="keys__list" aria-label="Keys">
          {KEYS.map((row) => (
            <li key={row.does}>
              <span className="keys__caps">
                {row.keys.map((label) => (
                  <Cap
                    key={label}
                    label={label}
                    pressed={label.split("").some((part) => pressed.has(part)) || pressed.has(label)}
                  />
                ))}
              </span>
              <span className="keys__does">{row.does}</span>
            </li>
          ))}
        </ul>
      </div>
    </Desk>
  );
}

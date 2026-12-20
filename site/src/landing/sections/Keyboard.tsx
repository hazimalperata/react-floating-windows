import { useEffect, useRef, useState } from "react";
import { CAPABILITIES, KEYS } from "../facts";
import { Mat } from "../mat/Mat";
import { Readout } from "./Readout";
import type { WinSpec } from "../mat/types";

const WINDOWS: WinSpec[] = [
  {
    id: "key-one",
    title: "Focus my bar",
    tone: "yellow",
    place: { x: 36, y: 40, w: 300, h: 180 },
    phone: { x: 14, y: 20, w: 250, h: 170 },
    body: (
      <>
        <p>Press Tab until this title bar has an outline. Then press the keys in the list.</p>
      </>
    ),
  },
  {
    id: "key-two",
    title: "Next one",
    tone: "blue",
    place: { x: 340, y: 210, w: 290, h: 160 },
    phone: false,
    body: (
      <p className="content__small">F6 moves focus to the next window. Shift and F6 goes back.</p>
    ),
  },
];

/** Maps what a cap shows to the value of `KeyboardEvent.key`. */
const KEY_NAMES: Record<string, string> = {
  "←": "ArrowLeft",
  "↑": "ArrowUp",
  "→": "ArrowRight",
  "↓": "ArrowDown",
  Esc: "Escape",
};

const ARROWS: Record<string, number> = { "→": 0, "↓": 90, "←": 180, "↑": 270 };

function Arrow({ turn }: { turn: number }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
      style={{ rotate: `${turn}deg` }}
    >
      <path
        d="M3 10h13M11 4.5L16.5 10 11 15.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function expand(keys: readonly string[]): string[] {
  return keys.flatMap((key) => (key === "←↑→↓" ? ["←", "↑", "→", "↓"] : [key]));
}

const READOUT_IDS = ["key-one", "key-two"];

function KeyReadout() {
  return <Readout ids={READOUT_IDS} />;
}

export function Keyboard() {
  const wrap = useRef<HTMLDivElement>(null);
  const [down, setDown] = useState<Set<string>>(new Set());

  useEffect(() => {
    const matHasFocus = () => {
      const active = document.activeElement;
      return (
        active !== null &&
        wrap.current?.querySelector("[data-window-surface]")?.contains(active) === true
      );
    };
    const press = (event: KeyboardEvent) => {
      if (!matHasFocus()) return;
      setDown((prev) => new Set(prev).add(event.key));
    };
    const release = (event: KeyboardEvent) => {
      setDown((prev) => {
        if (!prev.has(event.key)) return prev;
        const next = new Set(prev);
        next.delete(event.key);
        return next;
      });
    };
    const clear = () => setDown(new Set());
    document.addEventListener("keydown", press);
    document.addEventListener("keyup", release);
    window.addEventListener("blur", clear);
    return () => {
      document.removeEventListener("keydown", press);
      document.removeEventListener("keyup", release);
      window.removeEventListener("blur", clear);
    };
  }, []);

  const isDown = (cap: string) => down.has(KEY_NAMES[cap] ?? cap);
  const a11y = CAPABILITIES.find((group) => group.group === "Keyboard and accessibility");

  return (
    <section className="section" id="keys" aria-labelledby="keys-title">
      <div className="section__head">
        <p className="kicker kicker--yellow">Keyboard and accessibility</p>
        <h2 id="keys-title" className="section__title">
          No hands on the mouse.
        </h2>
        <p className="section__lede">
          Tab to a title bar on the mat, then press the keys. The caps press down with yours.
        </p>
      </div>

      <div ref={wrap} className="keys">
        <Mat
          label="Keyboard play mat with two live windows"
          floor="red"
          size="std"
          floorChildren={
            <>
              <div className="floor-dots" aria-hidden="true" />
              <div className="floor-quarter" aria-hidden="true" />
            </>
          }
          tools={<KeyReadout />}
          windows={WINDOWS}
          snap={{ zones: true }}
        />
        <ul className="caps-list" aria-label="Keys">
          {KEYS.map((row) => (
            <li className="caprow" key={row.does}>
              <span className="caprow__keys" aria-hidden="true">
                {expand(row.keys).map((cap) => (
                  <kbd key={cap} className="cap" data-down={isDown(cap) ? "" : undefined}>
                    {cap in ARROWS ? <Arrow turn={ARROWS[cap]!} /> : cap}
                  </kbd>
                ))}
              </span>
              <span className="caprow__does">
                <span className="sr-only">{row.keys.join(" ")}: </span>
                {row.does}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="a11y">
        <h3>What screen reader users get</h3>
        <ul>
          {a11y?.items
            .filter((item) => !item.startsWith("Arrow keys") && !item.startsWith("F6"))
            .map((item) => (
              <li key={item}>{item}</li>
            ))}
        </ul>
      </div>
    </section>
  );
}

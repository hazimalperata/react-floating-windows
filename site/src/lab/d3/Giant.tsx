import type { CSSProperties } from "react";

/**
 * Font sizes fitted to the measured width of each word in Anybody at weight 900: on desktop the
 * word fills the stage at the top of its breath (wdth 150); on a phone the axis only breathes up
 * to 90, so the same word can be set larger.
 */
const SIZES: Record<string, [desktop: string, phone: string]> = {
  windows: ["11.4vw", "18.5vw"],
  yours: ["17vw", "26vw"],
  "no mouse": ["11vw", "18vw"],
  snap: ["20.5vw", "30vw"],
  code: ["22vw", "30vw"],
  fits: ["26vw", "32vw"],
  install: ["14.2vw", "23vw"],
};

type GiantProps = {
  word: string;
  /** The copy inside a mask window: same box, no view timeline, hidden from assistive tech. */
  copy?: boolean;
};

/**
 * The enormous line of a section. It is decoration: the section's real heading is the small
 * `h2` in the mono column. Its width axis comes from the inherited `--wdth`.
 */
export function Giant({ word, copy = false }: GiantProps) {
  const [desktop, phone] = SIZES[word.toLowerCase()] ?? ["12vw", "20vw"];
  const classes = ["giant", copy ? "giant--copy" : "giant--main"].join(" ");
  return (
    <div
      className={classes}
      aria-hidden="true"
      style={{ "--fs-d": desktop, "--fs-p": phone, "--gt": "var(--giant-top)" } as CSSProperties}
    >
      <span>{word}</span>
    </div>
  );
}

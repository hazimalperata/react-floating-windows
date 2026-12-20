import type { ReactNode } from "react";
import type { WindowManagerStore } from "react-floating-windows";
import { CAPABILITIES, CSS_VARIABLES, DATA_ATTRIBUTES, KEYS, TAGLINES } from "../facts";
import type { CodeFile, Ctl, SectionId } from "./files";

export type Stores = { a?: WindowManagerStore; b?: WindowManagerStore };
export type Focus = string | ((file: CodeFile) => string | null);
export type Step = { focus: Focus; caption: ReactNode; run?: (stores: Stores) => void };

export type SectionDef = {
  id: SectionId;
  tab: string;
  title: ReactNode;
  lede: string;
  steps: Step[];
  /** Scroll length of the section in the pinned layout, in viewport heights. */
  vh: number;
  controls: readonly (keyof Ctl)[];
  /** Runs when the section scrolls in: the desk rearranges through the library's own calls. */
  enter?: (stores: Stores) => void;
};

const find =
  (text: string): Focus =>
  (file) =>
    file.lines.find((line) => line.text.includes(text))?.key ?? null;

const IDS = ["notes", "files", "tasks"] as const;
const openAll = (s: Stores) => {
  for (const id of IDS) s.a?.open(id);
};
const items = (index: number) => (
  <ul className="points">
    {CAPABILITIES[index]!.items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

export const SECTIONS: SectionDef[] = [
  {
    id: "hero",
    tab: "hero.tsx",
    title: (
      <>
        A window manager for React that <em>you style yourself.</em>
      </>
    ),
    lede: TAGLINES[0],
    vh: 1.1,
    controls: ["zones", "edges", "grid", "minW", "onTop", "cycleKey"],
    enter: (s) => {
      s.a?.close("files");
      s.a?.close("tasks");
      s.a?.open("notes");
      s.a?.restore("notes");
    },
    steps: [
      { focus: "pos", caption: "Drag the window. The two numbers in defaultPosition follow it." },
      { focus: "size", caption: "Resize it from the corner. The width and the height follow." },
      { focus: "snap", caption: "Change a prop. The window obeys at once and the line flashes." },
    ],
  },
  {
    id: "capabilities",
    tab: "capabilities.tsx",
    title: (
      <>
        What it <em>does</em>
      </>
    ),
    lede: "Run it. Each button is one call to the window manager, and the desk obeys.",
    vh: 1.9,
    controls: [],
    enter: (s) => {
      openAll(s);
      s.a?.cascade();
    },
    steps: [
      { focus: "map", caption: items(0), run: (s) => s.a?.cascade() },
      {
        focus: "snap-left",
        caption: items(1),
        run: (s) => {
          s.a?.snap("files", "left");
          s.a?.snap("tasks", "right");
        },
      },
      {
        focus: "tile",
        caption: items(2),
        run: (s) => {
          s.a?.restore("files");
          s.a?.restore("tasks");
          s.a?.tile(8);
        },
      },
    ],
  },
  {
    id: "styles",
    tab: "styles.css",
    title: (
      <>
        Style it <em>yourself</em>
      </>
    ),
    lede: "The library ships no styles. Pick a tab: the CSS you see is the CSS on the windows.",
    vh: 1.2,
    controls: [],
    enter: (s) => {
      openAll(s);
      s.a?.tile(12);
    },
    steps: [
      {
        focus: find("[data-active]"),
        caption: (
          <>
            State is on the DOM as data attributes:{" "}
            {DATA_ATTRIBUTES.map((name, index) => (
              <span key={name}>
                {index > 0 ? ", " : ""}
                <code>{name}</code>
              </span>
            ))}
            .
          </>
        ),
      },
      {
        focus: find("[data-dragging]"),
        caption: (
          <>
            The live rectangle is in CSS variables:{" "}
            {CSS_VARIABLES.map((name, index) => (
              <span key={name}>
                {index > 0 ? ", " : ""}
                <code>{name}</code>
              </span>
            ))}
            . No stylesheet, no class names, no colours come with the library.
          </>
        ),
      },
    ],
  },
  {
    id: "keyboard",
    tab: "keyboard.tsx",
    title: (
      <>
        Keyboard and <em>screen readers</em>
      </>
    ),
    lede: "Each window is a named, non-modal dialog. Moves and resizes are announced, and the console shows what is said.",
    vh: 1.2,
    controls: ["cycleKey"],
    enter: (s) => {
      s.a?.close("files");
      s.a?.close("tasks");
      s.a?.open("notes");
      s.a?.restore("notes");
    },
    steps: [
      { focus: "bar-a", caption: "Tab to the title bar of the window. It has a visible focus ring." },
      { focus: "moved", caption: "Arrows move it, Shift and arrows resize it. The live region text appears in the console." },
      { focus: "cycle", caption: "F6 moves focus from window to window. The key is a prop." },
    ],
  },
  {
    id: "layout",
    tab: "layout.tsx",
    title: (
      <>
        Snap, grid and <em>saved layouts</em>
      </>
    ),
    lede: "Drag a window to an edge or a corner: a preview shows where it lands. Rearrange, then reload.",
    vh: 1.3,
    controls: ["zones", "edges", "grid"],
    steps: [
      { focus: "persist", caption: items(4) },
      {
        focus: "snap",
        caption: "Windows snap to the zones, to each other and to the edges. A grid is used by drags and by the arrow keys.",
      },
      { focus: "change", caption: "The layout.json tab is the layout as it stands now, written by the library." },
    ],
  },
  {
    id: "taskbar",
    tab: "taskbar.tsx",
    title: (
      <>
        Code, <em>start to finish</em>
      </>
    ),
    lede: "A taskbar from useWindows(), and the core with no React at all.",
    vh: 1,
    controls: [],
    enter: (s) => {
      openAll(s);
      s.a?.cascade();
    },
    steps: [{ focus: find("useWindows()"), caption: "The bar under the desk is this component." }],
  },
  {
    id: "stack",
    tab: "stack.md",
    title: (
      <>
        Fits your <em>stack</em>
      </>
    ),
    lede: "No runtime dependencies. The parts work in a Next.js Server Component.",
    vh: 0.9,
    controls: [],
    enter: (s) => {
      openAll(s);
      s.a?.tile(12);
    },
    steps: [{ focus: "sizes", caption: "React 18 and 19, and the three browser engines it is tested in." }],
  },
  {
    id: "install",
    tab: "install.sh",
    title: (
      <>
        Install it, <em>then make it yours</em>
      </>
    ),
    lede: "One command, then write the CSS.",
    vh: 1,
    controls: [],
    steps: [{ focus: "install", caption: "" }],
  },
];

export const KEY_CHIPS = KEYS;

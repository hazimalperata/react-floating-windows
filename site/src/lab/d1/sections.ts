export type SectionId =
  | "welcome"
  | "features"
  | "skins"
  | "keyboard"
  | "snap"
  | "code"
  | "stack"
  | "about";

export type Section = {
  id: SectionId;
  /** The tab label on a phone. */
  short: string;
  /** The dock label. */
  label: string;
  /** The window title. */
  title: string;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  /** Where the window starts on a desktop desk. */
  x: number | "center";
  y: number | "center";
  /** Open at the start. */
  open: boolean;
  /** Boot stagger, in ms, for the windows that open at the start. */
  delay: number;
};

/** The dock order. The render order (and so the stacking at start) is in `RENDER_ORDER`. */
export const SECTIONS: readonly Section[] = [
  { id: "welcome", short: "Home", label: "Welcome", title: "Welcome", width: 560, height: 356, minWidth: 340, minHeight: 300, x: "center", y: "center", open: true, delay: 200 },
  { id: "features", short: "Does", label: "Features", title: "What it does", width: 600, height: 480, minWidth: 380, minHeight: 320, x: 36, y: 30, open: true, delay: 0 },
  { id: "skins", short: "Skins", label: "Skins", title: "Style it yourself", width: 700, height: 480, minWidth: 420, minHeight: 340, x: 110, y: 60, open: false, delay: 0 },
  { id: "keyboard", short: "Keys", label: "Keyboard", title: "Keyboard and accessibility", width: 420, height: 440, minWidth: 320, minHeight: 300, x: 985, y: 322, open: true, delay: 100 },
  { id: "snap", short: "Snap", label: "Snap", title: "Snap and layout", width: 540, height: 540, minWidth: 360, minHeight: 320, x: 700, y: 30, open: false, delay: 0 },
  { id: "code", short: "Code", label: "Code", title: "Code", width: 660, height: 470, minWidth: 380, minHeight: 300, x: 240, y: 80, open: false, delay: 0 },
  { id: "stack", short: "Stack", label: "Stack", title: "Fits your stack", width: 480, height: 520, minWidth: 340, minHeight: 300, x: 820, y: 70, open: false, delay: 0 },
  { id: "about", short: "About", label: "About", title: "About", width: 500, height: 420, minWidth: 340, minHeight: 300, x: 400, y: 120, open: false, delay: 0 },
];

export const RENDER_ORDER: readonly SectionId[] = [
  "skins",
  "snap",
  "code",
  "stack",
  "about",
  "features",
  "keyboard",
  "welcome",
];

export function section(id: SectionId): Section {
  const found = SECTIONS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown section ${id}`);
  return found;
}

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Where the three starting windows go, from the desk's size: they overlap, every title bar stays
 * reachable and nothing is cut by the desk's edge (checked at 1440 x 782, 1280 x 602, 1024 x 582).
 */
export function desktopStart(deskWidth: number, deskHeight: number): Partial<Record<SectionId, Rect>> {
  const pad = 24;
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  const features = {
    x: pad,
    y: pad,
    width: Math.round(Math.min(600, deskWidth * 0.46)),
    height: Math.round(Math.min(480, deskHeight * 0.62)),
  };
  const welcomeW = Math.round(clamp(deskWidth * 0.42, 400, 560));
  const welcomeH = Math.round(Math.min(356, deskHeight - 2 * pad));
  const welcome = {
    x: Math.round((deskWidth - welcomeW) / 2) - 30,
    y: Math.round((deskHeight - welcomeH) / 2),
    width: welcomeW,
    height: welcomeH,
  };
  const keyboardW = Math.round(clamp(deskWidth * 0.3, 340, 420));
  const keyboardH = Math.round(Math.min(420, deskHeight * 0.6));
  const keyboard = {
    x: Math.round(deskWidth - keyboardW - 12),
    y: Math.round(deskHeight - keyboardH - pad),
    width: keyboardW,
    height: keyboardH,
  };
  return { features, welcome, keyboard };
}

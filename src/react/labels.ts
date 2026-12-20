import type { Rect, SnapZone } from "../core";

/** Every string an end user could see or hear; the `labels` prop of the root overrides them. */
export type Labels = {
  close: string;
  minimize: string;
  maximize: string;
  restore: string;
  snap: (zone: SnapZone) => string;
  titleBarHelp: string;
  moved: (rect: Rect) => string;
  resized: (rect: Rect) => string;
  /** Announced when a button or Enter on the title bar maximizes the window. */
  maximized: string;
  /** Announced when a button or Enter on the title bar takes the window out of maximized or snapped. */
  restored: string;
  /** Announced when a button minimizes the window. */
  minimized: string;
  /** Announced when a snap button puts the window in `zone`. */
  snapped: (zone: SnapZone) => string;
};

export const DEFAULT_LABELS: Labels = {
  close: "Close",
  minimize: "Minimize",
  maximize: "Maximize",
  restore: "Restore",
  snap: (zone) => `Snap ${zone.replace("-", " ")}`,
  titleBarHelp:
    "Use the arrow keys to move the window, with Shift to resize it. Press Enter to maximize or restore it.",
  moved: (rect) => `Moved to ${Math.round(rect.x)}, ${Math.round(rect.y)}`,
  resized: (rect) => `Resized to ${Math.round(rect.width)} by ${Math.round(rect.height)}`,
  maximized: "Maximized",
  restored: "Restored",
  minimized: "Minimized",
  // A side is a half and a corner a quarter, wherever the lines between the zones are.
  snapped: (zone) =>
    `Snapped to the ${zone.replace("-", " ")} ${zone.includes("-") ? "corner" : "side"}`,
};

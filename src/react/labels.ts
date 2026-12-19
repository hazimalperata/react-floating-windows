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
};

export const DEFAULT_LABELS: Labels = {
  close: "Close",
  minimize: "Minimize",
  maximize: "Maximize",
  restore: "Restore",
  snap: (zone) => `Snap ${zone.replace("-", " ")}`,
  titleBarHelp: "Use the arrow keys to move the window. Hold Shift to resize it.",
  moved: (rect) => `Moved to ${Math.round(rect.x)}, ${Math.round(rect.y)}`,
  resized: (rect) => `Resized to ${Math.round(rect.width)} by ${Math.round(rect.height)}`,
};

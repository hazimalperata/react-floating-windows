import type { Rect, RestingStage, SnapZone, Stage } from "./types";

/** What is remembered about one window between sessions. */
export type LayoutEntry = {
  open: boolean;
  rect: Rect;
  stage: Stage;
  zone: SnapZone | null;
  restoreRect: Rect | null;
  prevStage: RestingStage | null;
};

export type Layout = { version: number; windows: Record<string, LayoutEntry>; order: string[] };

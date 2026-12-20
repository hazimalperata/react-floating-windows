import type { ReactNode } from "react";

export type Tone = "red" | "blue" | "yellow" | "paper";

export type Place = { x: number; y: number; w: number; h: number };

/** One window of a mat: the library's window, plus where it starts and what it holds. */
export type WinSpec = {
  id: string;
  title: string;
  tone: Tone;
  place: Place;
  /** A phone gets this place instead, or no window at all (`false`). */
  phone?: Place | false;
  min?: { w: number; h: number };
  body: ReactNode;
  /** Extra class on the frame, for a skin. */
  frameClass?: string;
};

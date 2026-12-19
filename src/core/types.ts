export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;

/** A pixel count, or a percentage of the surface such as `"50%"`. */
export type Length = number | `${number}%`;
export type PositionValue = Length | "center";

export type ResizeDirection =
  "top" | "right" | "bottom" | "left" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

export type SnapZone = "left" | "right" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** Where a dragged window lands if it is released now. */
export type DropTarget = SnapZone | "maximize";

export type Stage = "normal" | "minimized" | "maximized" | "snapped";
export type RestingStage = Exclude<Stage, "minimized">;

export type KeepInBounds = "full" | "titlebar";

export type SizeLimits = { minSize: Size; maxSize: Size; aspectRatio?: number };

export type SnapOptions = {
  edges: boolean;
  grid: number | null;
  windows: boolean;
  zones: boolean;
  threshold: number;
};

export const DEFAULT_MIN_SIZE: Size = { width: 120, height: 80 };
export const DEFAULT_MAX_SIZE: Size = { width: Infinity, height: Infinity };
export const DEFAULT_GRAB_AREA: Size = { width: 64, height: 32 };
export const DEFAULT_CASCADE_OFFSET = 32;
export const DEFAULT_SNAP: SnapOptions = {
  edges: false,
  grid: null,
  windows: false,
  zones: false,
  threshold: 12,
};

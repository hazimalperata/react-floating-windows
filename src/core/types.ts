/** A point in CSS pixels, in surface coordinates. */
export type Point = { x: number; y: number };
/** A width and height in CSS pixels. */
export type Size = { width: number; height: number };
/** A rectangle by its top-left corner and size, in CSS pixels. */
export type Rect = Point & Size;

/** A pixel count, or a percentage of the surface such as `"50%"`. */
export type Length = number | `${number}%`;
/** A `Length`, or `"center"` to center the window on that axis. */
export type PositionValue = Length | "center";

/** The edge or corner a resize drags; the opposite one stays put. */
export type ResizeDirection =
  "top" | "right" | "bottom" | "left" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** A half or a quarter of the surface. */
export type SnapZone = "left" | "right" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** Where a dragged window lands if it is released now. */
export type DropTarget = SnapZone | "maximize";

/**
 * How a window is shown. `normal` windows have their own rectangle; `maximized` fills the surface;
 * `snapped` fills a zone; `minimized` is hidden and remembers the stage it came from.
 */
export type Stage = "normal" | "minimized" | "maximized" | "snapped";
/** A stage a window can be restored to: every stage but minimized. */
export type RestingStage = Exclude<Stage, "minimized">;

/**
 * `"full"`: a window stays entirely on the surface. `"titlebar"`: it may leave it as long as its
 * grab area stays on it.
 */
export type KeepInBounds = "full" | "titlebar";

/** Size limits with defaults filled in; `normalizeLimits` builds one. */
export type SizeLimits = { minSize: Size; maxSize: Size; aspectRatio?: number };

/** What a dragged or resized window snaps to. The defaults are in `DEFAULT_SNAP`. */
export type SnapOptions = {
  /** Snap to the edges of the surface. */
  edges: boolean;
  /** Snap to a grid of this spacing in pixels when nothing else is near; `null` for none. */
  grid: number | null;
  /** Snap to the edges of other open windows. */
  windows: boolean;
  /** Offer drop targets (halves, quarters, maximize) when the pointer reaches an edge. */
  zones: boolean;
  /**
   * Resizing a snapped window at the line it shares with a neighbour moves that line, and the
   * snapped windows on both sides follow, instead of freeing the window from its zone.
   */
  linkedResize: boolean;
  /** How close, in pixels, an edge or the pointer must come to snap. */
  threshold: number;
};

/** The smallest a window gets unless its config says otherwise. */
export const DEFAULT_MIN_SIZE: Readonly<Size> = Object.freeze({ width: 120, height: 80 });
/** No maximum. */
export const DEFAULT_MAX_SIZE: Readonly<Size> = Object.freeze({
  width: Infinity,
  height: Infinity,
});
/** The size of a window whose config gives none. */
export const DEFAULT_SIZE: Readonly<Size> = Object.freeze({ width: 480, height: 320 });
/** The part of a window that stays reachable in `"titlebar"` mode. */
export const DEFAULT_GRAB_AREA: Readonly<Size> = Object.freeze({ width: 64, height: 32 });
/** The step of a cascade, in pixels. */
export const DEFAULT_CASCADE_OFFSET = 32;
/** Snapping is off until asked for. */
export const DEFAULT_SNAP: Readonly<SnapOptions> = Object.freeze({
  edges: false,
  grid: null,
  windows: false,
  zones: false,
  linkedResize: true,
  threshold: 12,
});

/**
 * Where the lines between the snap zones run, as fractions of the surface strictly between 0 and
 * 1. Every snapped window, the snap preview and the saved layout follow them.
 */
export type ZoneSplit = {
  /** The vertical line between the left and the right zones, as a fraction of the width. */
  x: number;
  /** The horizontal line between the two left quarters, as a fraction of the height. */
  yLeft: number;
  /** The horizontal line between the two right quarters, as a fraction of the height. */
  yRight: number;
};

/** The zones meet at the middle of the surface until a line is moved. */
export const DEFAULT_ZONE_SPLIT: Readonly<ZoneSplit> = Object.freeze({
  x: 0.5,
  yLeft: 0.5,
  yRight: 0.5,
});

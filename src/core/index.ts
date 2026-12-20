export * from "./types";
export { clampRect, clampSize, normalizeLimits } from "./geometry/clamp";
export { resizeRect } from "./geometry/resize";
export { resolveLength, resolvePosition } from "./geometry/resolve";
export { snapMove, snapResize } from "./geometry/snap";
export type { SnapContext } from "./geometry/snap";
export { dropTargetAt, zoneRect } from "./geometry/zones";
export { cascadePosition, tileRects } from "./geometry/arrange";
export { createWindowManager } from "./store";
export { getWindow, landingRect } from "./transitions";
export type {
  GestureHandle,
  GestureState,
  ResolvedWindowManagerOptions,
  UnregisterOptions,
  WindowConfig,
  WindowConfigPatch,
  WindowManagerOptions,
  WindowManagerState,
  WindowManagerStore,
  WindowState,
} from "./manager-types";
export { parseLayout } from "./layout";
export type { Layout, LayoutEntry } from "./layout";

export * as WindowManager from "./react/manager/parts";
export * as Window from "./react/window/parts";
export { useWindow, useWindowManager, useWindows } from "./react/hooks";
export type { UseWindowResult, WindowInfo } from "./react/hooks";
export type { WindowPartState } from "./react/context";
export type { Labels } from "./react/labels";
export type { PartProps, RenderProps } from "./react/render";
// From the core, the values a React user calls and every public type. The geometry helpers and
// the `DEFAULT_*` constants are for other renderers: they come from `react-floating-windows/core`.
export { createWindowManager, getWindow, parseLayout } from "./core";
export type {
  DropTarget,
  GestureHandle,
  GestureState,
  KeepInBounds,
  Layout,
  LayoutEntry,
  Length,
  Point,
  PositionValue,
  Rect,
  ResizeDirection,
  ResolvedWindowManagerOptions,
  RestingStage,
  Size,
  SizeLimits,
  SnapContext,
  SnapOptions,
  SnapZone,
  Stage,
  UnregisterOptions,
  WindowConfig,
  WindowConfigPatch,
  WindowManagerOptions,
  WindowManagerState,
  WindowManagerStore,
  WindowState,
  ZoneSplit,
} from "./core";

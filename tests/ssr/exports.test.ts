import { expect, test } from "vitest";
import * as core from "../../src/core";
import * as react from "../../src";
// A type that went missing from the React entry fails the type check, not the run.
import type {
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
} from "../../src";

test("the React entry re-exports every value of the core entry", () => {
  const missing = Object.keys(core).filter((name) => !(name in react));
  expect(missing).toEqual([]);
  for (const name of Object.keys(core)) {
    expect((react as Record<string, unknown>)[name]).toBe((core as Record<string, unknown>)[name]);
  }
});

test("the names a React user needs are there", () => {
  for (const name of [
    "createWindowManager",
    "parseLayout",
    "getWindow",
    "DEFAULT_SNAP",
    "DEFAULT_SIZE",
    "DEFAULT_MIN_SIZE",
    "DEFAULT_MAX_SIZE",
    "DEFAULT_GRAB_AREA",
    "DEFAULT_CASCADE_OFFSET",
    "clampRect",
    "resizeRect",
    "snapMove",
    "zoneRect",
    "dropTargetAt",
    "tileRects",
    "cascadePosition",
    "WindowManager",
    "Window",
    "useWindow",
    "useWindows",
    "useWindowManager",
  ]) {
    expect(react, name).toHaveProperty(name);
  }
});

test("the parts include the snap preview", () => {
  expect(react.WindowManager).toHaveProperty("SnapPreview");
});

// Used so the type-only imports above are not reported as unused.
export type Exported = [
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
];

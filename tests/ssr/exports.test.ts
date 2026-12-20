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
  ZoneSplit,
} from "../../src";

/** The core's values that a React user calls: a store made outside, a saved layout, one window. */
const CORE_VALUES = ["createWindowManager", "getWindow", "parseLayout"];

test("the React entry exports exactly the parts, the hooks and three values of the core", () => {
  expect(Object.keys(react).sort()).toEqual(
    [
      ...CORE_VALUES,
      "Window",
      "WindowManager",
      "useWindow",
      "useWindowManager",
      "useWindows",
    ].sort(),
  );
  for (const name of CORE_VALUES) {
    expect((react as Record<string, unknown>)[name]).toBe((core as Record<string, unknown>)[name]);
  }
});

test("the geometry helpers and the defaults come from the core entry only", () => {
  const coreOnly = Object.keys(core).filter((name) => !CORE_VALUES.includes(name));
  expect(coreOnly).toEqual(
    expect.arrayContaining([
      "DEFAULT_SNAP",
      "DEFAULT_ZONE_SPLIT",
      "clampRect",
      "landingRect",
      "resolveLength",
    ]),
  );
  for (const name of coreOnly) expect(react, name).not.toHaveProperty(name);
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
  ZoneSplit,
];

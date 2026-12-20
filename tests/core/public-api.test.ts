import { describe, expect, expectTypeOf, it } from "vitest";
import * as core from "../../src/core/index";
import {
  createWindowManager,
  DEFAULT_GRAB_AREA,
  DEFAULT_MAX_SIZE,
  DEFAULT_MIN_SIZE,
  DEFAULT_SIZE,
  DEFAULT_SNAP,
  DEFAULT_ZONE_SPLIT,
  getWindow,
  parseLayout,
  type GestureHandle,
  type Layout,
  type LayoutEntry,
  type Point,
  type Rect,
  type ResizeDirection,
  type ResolvedWindowManagerOptions,
  type Size,
  type SnapOptions,
  type SnapZone,
  type UnregisterOptions,
  type WindowConfig,
  type WindowConfigPatch,
  type WindowManagerOptions,
  type WindowManagerState,
  type WindowManagerStore,
  type WindowState,
} from "../../src/core/index";

describe("the core entry", () => {
  it("exports exactly these values", () => {
    expect(Object.keys(core).sort()).toEqual([
      "DEFAULT_CASCADE_OFFSET",
      "DEFAULT_GRAB_AREA",
      "DEFAULT_MAX_SIZE",
      "DEFAULT_MIN_SIZE",
      "DEFAULT_SIZE",
      "DEFAULT_SNAP",
      "DEFAULT_ZONE_SPLIT",
      "cascadePosition",
      "clampRect",
      "clampSize",
      "createWindowManager",
      "dropTargetAt",
      "getWindow",
      "landingRect",
      "normalizeLimits",
      "parseLayout",
      "resizeRect",
      "resolveLength",
      "resolvePosition",
      "snapMove",
      "snapResize",
      "tileRects",
      "zoneRect",
    ]);
  });

  it.each([
    ["DEFAULT_GRAB_AREA", DEFAULT_GRAB_AREA],
    ["DEFAULT_MAX_SIZE", DEFAULT_MAX_SIZE],
    ["DEFAULT_MIN_SIZE", DEFAULT_MIN_SIZE],
    ["DEFAULT_SIZE", DEFAULT_SIZE],
    ["DEFAULT_SNAP", DEFAULT_SNAP],
    ["DEFAULT_ZONE_SPLIT", DEFAULT_ZONE_SPLIT],
  ])("freezes %s", (_name, value) => {
    expect(Object.isFrozen(value)).toBe(true);
  });

  it("finds only registered windows with getWindow, whatever the id", () => {
    const m = createWindowManager();
    m.register({ id: "a" });
    const state = m.getSnapshot();
    expect(getWindow(state, "a")?.id).toBe("a");
    expect(getWindow(state, "constructor")).toBeUndefined();
    expect(getWindow(state, "__proto__")).toBeUndefined();
    expect(getWindow(state, "toString")).toBeUndefined();
  });
});

describe("the public types", () => {
  it("builds a manager without options", () => {
    expectTypeOf(createWindowManager).toBeCallableWith();
    expectTypeOf(createWindowManager).toBeCallableWith({ keepInBounds: "titlebar" });
    expectTypeOf(createWindowManager()).toEqualTypeOf<WindowManagerStore>();
  });

  it("types the store's methods", () => {
    expectTypeOf<WindowManagerStore["getSnapshot"]>().returns.toEqualTypeOf<WindowManagerState>();
    expectTypeOf<WindowManagerStore["register"]>().parameter(0).toEqualTypeOf<WindowConfig>();
    expectTypeOf<WindowManagerStore["register"]>().returns.toEqualTypeOf<
      (options?: UnregisterOptions) => void
    >();
    expectTypeOf<WindowManagerStore["forget"]>().parameters.toEqualTypeOf<[id: string]>();
    expectTypeOf<WindowManagerStore["configure"]>().parameter(1).toEqualTypeOf<WindowConfigPatch>();
    expectTypeOf<WindowManagerStore["getRect"]>().returns.toEqualTypeOf<Rect | undefined>();
    expectTypeOf<WindowManagerStore["subscribeRect"]>()
      .parameter(1)
      .toEqualTypeOf<(rect: Rect) => void>();
    expectTypeOf<WindowManagerStore["snap"]>().parameter(1).toEqualTypeOf<SnapZone>();
    expectTypeOf<WindowManagerStore["moveTo"]>().parameter(1).toEqualTypeOf<Point>();
    expectTypeOf<WindowManagerStore["resizeTo"]>().parameter(1).toEqualTypeOf<Size>();
    expectTypeOf<WindowManagerStore["beginGesture"]>()
      .parameter(1)
      .toEqualTypeOf<"move" | { resize: ResizeDirection }>();
    expectTypeOf<
      WindowManagerStore["beginGesture"]
    >().returns.toEqualTypeOf<GestureHandle | null>();
    expectTypeOf<WindowManagerStore["setOptions"]>()
      .parameter(0)
      .toEqualTypeOf<Omit<WindowManagerOptions, "layout" | "layoutVersion">>();
    expectTypeOf<WindowManagerStore["getLayout"]>().returns.toEqualTypeOf<Layout>();
    expectTypeOf<
      WindowManagerStore["getOptions"]
    >().returns.toEqualTypeOf<ResolvedWindowManagerOptions>();
    expectTypeOf<WindowManagerStore["getSnap"]>().parameters.toEqualTypeOf<[id: string]>();
    expectTypeOf<WindowManagerStore["getSnap"]>().returns.toEqualTypeOf<Readonly<SnapOptions>>();
    expectTypeOf<ResolvedWindowManagerOptions["snap"]>().toEqualTypeOf<Readonly<SnapOptions>>();
    expectTypeOf<WindowManagerStore["setLayout"]>().parameter(0).toEqualTypeOf<Layout>();
  });

  it("lets a config clear its limits with null and leave out the size", () => {
    expectTypeOf<{ id: "a" }>().toExtend<WindowConfig>();
    expectTypeOf<WindowConfigPatch["minSize"]>().toEqualTypeOf<Size | null | undefined>();
    expectTypeOf<WindowConfigPatch["aspectRatio"]>().toEqualTypeOf<number | null | undefined>();
    expectTypeOf<WindowConfigPatch["alwaysOnTop"]>().toEqualTypeOf<boolean | null | undefined>();
    expectTypeOf<WindowConfigPatch["title"]>().toEqualTypeOf<string | null | undefined>();
  });

  it("types a layout and its parse", () => {
    expectTypeOf(parseLayout).returns.toEqualTypeOf<Layout | null>();
    expectTypeOf<Layout["activeId"]>().toEqualTypeOf<string | null>();
    expectTypeOf<Layout["windows"]>().toEqualTypeOf<Record<string, LayoutEntry>>();
    expectTypeOf<Layout["order"]>().toEqualTypeOf<string[]>();
  });

  it("types a window's state", () => {
    expectTypeOf<WindowState["rect"]>().toEqualTypeOf<Rect>();
    expectTypeOf<WindowState["title"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<WindowState["zone"]>().toEqualTypeOf<SnapZone | null>();
    expectTypeOf<WindowManagerState["ids"]>().toEqualTypeOf<readonly string[]>();
    expectTypeOf(getWindow).returns.toEqualTypeOf<WindowState | undefined>();
  });
});

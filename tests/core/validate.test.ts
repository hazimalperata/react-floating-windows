import { describe, expect, it, vi } from "vitest";
import { parseLayout } from "../../src/core/layout";
import type { WindowConfig, WindowManagerOptions } from "../../src/core/manager-types";
import { createWindowManager } from "../../src/core/store";
import type { Rect, Size } from "../../src/core/types";

const B: Size = { width: 800, height: 600 };
const R: Rect = { x: 100, y: 100, width: 300, height: 200 };
const RB: Rect = { x: 500, y: 100, width: 200, height: 200 };

function setup(configs: WindowConfig[] = [], options?: WindowManagerOptions) {
  const manager = createWindowManager(options);
  manager.setBounds(B);
  for (const config of configs) manager.register(config);
  return manager;
}

const at = (id: string, rect: Rect = R, extra: Partial<WindowConfig> = {}): WindowConfig => ({
  id,
  open: true,
  size: { width: rect.width, height: rect.height },
  position: { x: rect.x, y: rect.y },
  ...extra,
});

/** Drags `a` from (150, 110) by (100, 100) and returns the live rectangle. */
function dragA(m: ReturnType<typeof setup>): Rect | undefined {
  const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
  gesture?.update({ x: 250, y: 210 });
  return m.getRect("a");
}

const MOVED: Rect = { x: 200, y: 200, width: 300, height: 200 };

describe("snap options that are undefined or not numbers", () => {
  it("keeps the default grid when the manager's grid is undefined", () => {
    const m = setup([at("a"), at("b", RB)], { snap: { edges: true, grid: undefined } });
    expect(dragA(m)).toEqual(MOVED);
  });

  it("commits a finite rectangle and a layout that parses", () => {
    const m = setup([at("a"), at("b", RB)], { snap: { edges: true, grid: undefined } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 250, y: 210 });
    gesture?.commit();
    expect(m.getSnapshot().windows.a?.rect).toEqual(MOVED);
    expect(parseLayout(m.getLayout(), 1)).not.toBeNull();
  });

  it.each([
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["0", 0],
    ["a negative number", -20],
    ["a grid below 1e-6", 1e-7],
    ["a grid that overflows a division", 1e-320],
    ["a string", "20" as never],
  ])("turns the grid off for a grid of %s", (_name, grid) => {
    const m = setup([at("a")], { snap: { edges: true, grid } });
    expect(dragA(m)).toEqual(MOVED);
  });

  it("skips an undefined grid in setOptions and keeps the previous one", () => {
    const m = setup([at("a")], { snap: { grid: 50 } });
    m.setOptions({ snap: { windows: true, grid: undefined } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 243, y: 213 });
    // Raw 193, 203: the grid of 50 still applies.
    expect(m.getRect("a")).toMatchObject({ x: 200, y: 200 });
  });

  it("turns the grid off when setOptions gives NaN", () => {
    const m = setup([at("a")], { snap: { grid: 50 } });
    m.setOptions({ snap: { grid: NaN } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 243, y: 213 });
    expect(m.getRect("a")).toMatchObject({ x: 193, y: 203 });
  });

  it("keeps the default threshold when it is undefined, so zones still work", () => {
    const m = setup([at("a")], { snap: { zones: true, threshold: undefined } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 2, y: 300 });
    expect(m.getSnapshot().gesture?.dropTarget).toBe("left");
  });

  it.each([
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["a negative number", -1],
  ])("keeps the default threshold for a threshold of %s", (_name, threshold) => {
    const m = setup([at("a")], { snap: { zones: true, threshold } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 12, y: 300 });
    expect(m.getSnapshot().gesture?.dropTarget).toBe("left");
    gesture?.update({ x: 13, y: 300 });
    expect(m.getSnapshot().gesture?.dropTarget).toBeNull();
  });

  it("keeps the default for a switch that is not a boolean", () => {
    const m = setup([at("a")], { snap: { zones: "yes" as never } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 2, y: 300 });
    expect(m.getSnapshot().gesture?.dropTarget).toBeNull();
  });

  it("keeps the default for a linked resize that is not a boolean, and takes false", () => {
    const m = setup([at("a")], { snap: { linkedResize: "no" as never } });
    expect(m.getOptions().snap.linkedResize).toBe(true);
    m.setOptions({ snap: { linkedResize: false } });
    expect(m.getOptions().snap.linkedResize).toBe(false);
    const options = m.getOptions();
    m.setOptions({ snap: { linkedResize: false } });
    expect(m.getOptions()).toBe(options);
  });

  it("applies the same rules to a window's own snap options", () => {
    const m = setup(
      [at("a", R, { snap: { grid: undefined, threshold: NaN, windows: "no" as never } })],
      { snap: { grid: 50, zones: true } },
    );
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 243, y: 213 });
    expect(m.getRect("a")).toMatchObject({ x: 200, y: 200 });
    gesture?.update({ x: 12, y: 300 });
    expect(m.getSnapshot().gesture?.dropTarget).toBe("left");
  });

  it("lets a window turn the manager's grid off with an invalid grid of its own", () => {
    const m = setup([at("a", R, { snap: { grid: NaN } })], { snap: { grid: 50 } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 243, y: 213 });
    expect(m.getRect("a")).toMatchObject({ x: 193, y: 203 });
  });
});

describe("other manager options that are numbers or sizes", () => {
  it("keeps the default grab area when it holds NaN (titlebar mode)", () => {
    const m = setup([at("a")], {
      keepInBounds: "titlebar",
      grabArea: { width: NaN, height: 32 },
    });
    m.moveTo("a", { x: 10, y: 10 });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 10, y: 10, width: 300, height: 200 });
    m.moveTo("a", { x: 900, y: 10 });
    // The default grab area of 64 keeps 64 px of the title bar on the surface.
    expect(m.getSnapshot().windows.a?.rect.x).toBe(736);
  });

  it.each([
    ["a negative width", { width: -1, height: 32 }],
    ["an infinite height", { width: 64, height: Infinity }],
    ["null", null as never],
    ["a string", "64" as never],
  ])("keeps the previous grab area when setOptions gives %s", (_name, grabArea) => {
    const m = setup([at("a")], { keepInBounds: "titlebar", grabArea: { width: 100, height: 32 } });
    m.setOptions({ grabArea });
    m.moveTo("a", { x: 900, y: 10 });
    expect(m.getSnapshot().windows.a?.rect.x).toBe(700);
  });

  it("keeps the default cascade offset when it is not a finite number", () => {
    for (const cascadeOffset of [NaN, Infinity, -10, "8" as never]) {
      const size = { width: 300, height: 200 };
      const m = setup(
        [
          { id: "a", size },
          { id: "b", size },
        ],
        { cascadeOffset },
      );
      expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 32, y: 32 });
      expect(m.getSnapshot().windows.b?.rect).toMatchObject({ x: 64, y: 64 });
    }
  });

  it("keeps the previous cascade offset when setOptions gives an invalid one", () => {
    const size = { width: 300, height: 200 };
    const m = setup([], { cascadeOffset: 10 });
    m.setOptions({ cascadeOffset: NaN });
    m.register({ id: "a", size });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 10, y: 10 });
  });

  it("uses version 1 when the layout version is not a finite number", () => {
    for (const layoutVersion of [NaN, Infinity, "2" as never]) {
      const m = setup([at("a")], { layoutVersion });
      expect(m.getLayout().version).toBe(1);
      expect(parseLayout(m.getLayout(), 1)).not.toBeNull();
    }
  });

  it("uses titlebar when keepInBounds is unknown, and keeps the previous value in setOptions", () => {
    const m = setup([at("a")], { keepInBounds: "nope" as never });
    m.moveTo("a", { x: 900, y: 10 });
    expect(m.getSnapshot().windows.a?.rect.x).toBe(736);

    const t = setup([at("a")], { keepInBounds: "titlebar" });
    t.setOptions({ keepInBounds: "nope" as never });
    t.moveTo("a", { x: 900, y: 10 });
    expect(t.getSnapshot().windows.a?.rect.x).toBe(736);
  });

  it("ignores a patch that is not an object", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    expect(() => m.setOptions(null as never)).not.toThrow();
    expect(() => m.setOptions("x" as never)).not.toThrow();
    expect(m.getSnapshot()).toBe(before);
    expect(states).not.toHaveBeenCalled();
  });
});

describe("the last line of defence against rectangles that are not finite", () => {
  it("ignores a resizeBy that overflows to Infinity in titlebar mode", () => {
    const m = setup([at("a")], { keepInBounds: "titlebar" });
    m.resizeBy("a", { width: 1e308, height: 0 });
    const after = m.getSnapshot();
    expect(after.windows.a?.rect.width).toBe(1e308);
    const states = vi.fn();
    m.subscribe(states);
    m.resizeBy("a", { width: 1e308, height: 0 });
    expect(m.getSnapshot()).toBe(after);
    expect(states).not.toHaveBeenCalled();
    expect(m.getRect("a")?.width).toBe(1e308);
    expect(parseLayout(JSON.parse(JSON.stringify(m.getLayout())), 1)).not.toBeNull();
  });

  it("keeps a huge rectangle from a layout entry finite and parseable", () => {
    const m = setup([at("a")], { keepInBounds: "titlebar" });
    m.setLayout({
      version: 1,
      windows: {
        a: {
          open: true,
          rect: { x: 0, y: 0, width: 1e308, height: 1e308 },
          stage: "normal",
          zone: null,
          restoreRect: null,
          prevStage: null,
        },
      },
      order: ["a"],
      activeId: null,
    });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ width: 1e308, height: 1e308 });
    const after = m.getSnapshot();
    m.resizeBy("a", { width: 1e308, height: 1e308 });
    expect(m.getSnapshot()).toBe(after);
    // The move overflows to Infinity too, but keeping the title bar reachable brings it back.
    m.moveBy("a", { x: 1e308, y: 1e308 });
    expect(m.getSnapshot().windows.a?.rect).toEqual({
      x: 736,
      y: 568,
      width: 1e308,
      height: 1e308,
    });
    expect(parseLayout(JSON.parse(JSON.stringify(m.getLayout())), 1)).not.toBeNull();
  });

  it("keeps every rectangle of a gesture finite, whatever the pointer reports", () => {
    const m = setup([at("a")], { snap: { grid: 20 } });
    const gesture = m.beginGesture("a", "move", { x: -1e308, y: 110 });
    const finite = () => Object.values(m.getRect("a") ?? {}).every(Number.isFinite);
    // A move reads the pointer clamped to the surface, so the delta stays a number; the grid
    // would turn an infinite one into NaN, and such a frame is skipped.
    gesture?.update({ x: 1e308, y: 110 });
    expect(finite()).toBe(true);
    gesture?.update({ x: -1e308 + 10, y: 110 });
    gesture?.commit();
    expect(Object.values(m.getSnapshot().windows.a?.rect ?? {}).every(Number.isFinite)).toBe(true);
    const resize = m.beginGesture("a", { resize: "right" }, { x: -1e308, y: 110 });
    resize?.update({ x: 1e308, y: 110 });
    expect(finite()).toBe(true);
    resize?.commit();
    expect(Object.values(m.getSnapshot().windows.a?.rect ?? {}).every(Number.isFinite)).toBe(true);
  });

  it("registers a window that could not be placed, leaves it waiting, and keeps its entry", () => {
    const huge = {
      open: true,
      rect: { x: 0, y: 0, width: 1e308, height: 1 },
      stage: "normal",
      zone: null,
      restoreRect: null,
      prevStage: null,
    } as const;
    const m = setup([], {
      keepInBounds: "titlebar",
      layout: { version: 1, windows: { a: huge }, order: ["a"], activeId: null },
    });
    // In titlebar mode the size is not capped by the bounds, and a ratio of 0.001 turns a width
    // of 1e308 into an infinite height.
    const unregister = m.register(at("a", R, { aspectRatio: 0.001 }));
    expect(typeof unregister).toBe("function");
    expect(m.getSnapshot().windows.a).toMatchObject({ placed: false });
    expect(m.getLayout().windows.a).toEqual(huge);
    unregister();
    expect(m.getSnapshot().ids).toEqual([]);
    expect(m.getLayout().windows.a).toEqual(huge);
    // A config without the ratio registers from the same entry.
    m.register(at("a"));
    expect(m.getSnapshot().windows.a?.rect.width).toBe(1e308);
  });
});

import { describe, expect, it, vi } from "vitest";
import { normalizeLimits } from "../../src/core/geometry/clamp";
import { resolveLength } from "../../src/core/geometry/resolve";
import type { WindowConfig, WindowManagerOptions } from "../../src/core/manager-types";
import { createWindowManager } from "../../src/core/store";
import { DEFAULT_SIZE, type Length, type Rect, type Size } from "../../src/core/types";

const B: Size = { width: 800, height: 600 };
const R: Rect = { x: 100, y: 100, width: 300, height: 200 };

function setup(configs: WindowConfig[] = [], options?: WindowManagerOptions) {
  const manager = createWindowManager(options);
  manager.setBounds(B);
  for (const config of configs) manager.register(config);
  return manager;
}

const at = (id: string, extra: Partial<WindowConfig> = {}): WindowConfig => ({
  id,
  open: true,
  size: { width: R.width, height: R.height },
  position: { x: R.x, y: R.y },
  ...extra,
});

/** Calls `run` and reports how many state notifications it caused. */
function count(m: ReturnType<typeof setup>, run: () => void): number {
  const listener = vi.fn();
  const stop = m.subscribe(listener);
  run();
  stop();
  return listener.mock.calls.length;
}

const rectOf = (m: ReturnType<typeof setup>, id = "a") => m.getSnapshot().windows[id]?.rect;

describe("configure: undefined keeps a setting, null clears it", () => {
  it("clears a minimum without shrinking the window, so smaller sizes are allowed again", () => {
    const m = setup([at("a")]);
    expect(count(m, () => m.configure("a", { minSize: { width: 400, height: 300 } }))).toBe(1);
    expect(rectOf(m)).toMatchObject({ width: 400, height: 300 });
    m.configure("a", { minSize: undefined });
    m.resizeTo("a", { width: 50, height: 50 });
    expect(rectOf(m)).toMatchObject({ width: 400, height: 300 });
    expect(count(m, () => m.configure("a", { minSize: null }))).toBe(0);
    expect(rectOf(m)).toMatchObject({ width: 400, height: 300 });
    m.resizeTo("a", { width: 50, height: 50 });
    // The built-in minimum is all that is left.
    expect(rectOf(m)).toMatchObject({ width: 120, height: 80 });
  });

  it("clears a maximum without growing the window", () => {
    const m = setup([at("a")]);
    m.configure("a", { maxSize: { width: 200, height: 150 } });
    expect(rectOf(m)).toMatchObject({ width: 200, height: 150 });
    const before = m.getSnapshot();
    expect(count(m, () => m.configure("a", { maxSize: null }))).toBe(0);
    expect(m.getSnapshot()).toBe(before);
    m.resizeTo("a", { width: 500, height: 400 });
    expect(rectOf(m)).toMatchObject({ width: 500, height: 400 });
  });

  it("clears an aspect ratio and leaves the rectangle as it is", () => {
    const m = setup([at("a")]);
    m.configure("a", { aspectRatio: 2 });
    const fitted = rectOf(m);
    expect((fitted?.width ?? 0) / (fitted?.height ?? 1)).toBeCloseTo(2);
    m.configure("a", { aspectRatio: undefined });
    m.resizeTo("a", { width: 300, height: 300 });
    expect(rectOf(m)?.width).not.toBe(rectOf(m)?.height);
    const kept = rectOf(m);
    expect(count(m, () => m.configure("a", { aspectRatio: null }))).toBe(0);
    expect(rectOf(m)).toBe(kept);
    m.resizeTo("a", { width: 300, height: 300 });
    expect(rectOf(m)).toMatchObject({ width: 300, height: 300 });
  });

  it("clears the window's own snapping, which brings back the manager's", () => {
    const m = setup([at("a")], { snap: { grid: 50 } });
    const drag = () => {
      m.moveTo("a", { x: 100, y: 100 });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 187, y: 110 });
      gesture?.commit();
      return rectOf(m)?.x;
    };
    m.configure("a", { snap: false });
    expect(drag()).toBe(137);
    m.configure("a", { snap: undefined });
    expect(drag()).toBe(137);
    expect(count(m, () => m.configure("a", { snap: null }))).toBe(0);
    expect(drag()).toBe(150);
  });

  it("clears a title", () => {
    const m = setup([at("a", { title: "Notes" })]);
    expect(count(m, () => m.configure("a", { title: undefined }))).toBe(0);
    expect(m.getSnapshot().windows.a?.title).toBe("Notes");
    expect(count(m, () => m.configure("a", { title: null }))).toBe(1);
    expect(m.getSnapshot().windows.a?.title).toBeUndefined();
  });

  it("clears always-on-top back to false", () => {
    const m = setup([at("a"), at("b")]);
    m.configure("a", { alwaysOnTop: true });
    expect(m.getSnapshot().order).toEqual(["b", "a"]);
    expect(count(m, () => m.configure("a", { alwaysOnTop: undefined }))).toBe(0);
    expect(m.getSnapshot().windows.a?.alwaysOnTop).toBe(true);
    expect(count(m, () => m.configure("a", { alwaysOnTop: null }))).toBe(1);
    expect(m.getSnapshot().windows.a?.alwaysOnTop).toBe(false);
  });

  it("changes nothing and notifies nobody when what is cleared was never set", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const calls = count(m, () =>
      m.configure("a", {
        title: null,
        minSize: null,
        maxSize: null,
        aspectRatio: null,
        alwaysOnTop: null,
        snap: null,
      }),
    );
    expect(calls).toBe(0);
    expect(m.getSnapshot()).toBe(before);
  });

  it("keeps the previous value when a non-null value is invalid", () => {
    const m = setup([at("a", { title: "Notes", alwaysOnTop: true })]);
    m.configure("a", { minSize: { width: 400, height: 300 } });
    const before = m.getSnapshot();
    const calls = count(m, () =>
      m.configure("a", {
        title: 5 as never,
        minSize: { width: NaN, height: 10 },
        alwaysOnTop: "yes" as never,
        snap: "on" as never,
      }),
    );
    expect(calls).toBe(0);
    expect(m.getSnapshot()).toBe(before);
    m.resizeTo("a", { width: 50, height: 50 });
    expect(rectOf(m)).toMatchObject({ width: 400, height: 300 });
  });

  it("takes null at registration as not set", () => {
    const m = setup([
      at("a", {
        title: null,
        minSize: null,
        maxSize: null,
        aspectRatio: null,
        alwaysOnTop: null,
        snap: null,
      }),
    ]);
    expect(m.getSnapshot().windows.a).toMatchObject({ title: undefined, alwaysOnTop: false });
    expect(rectOf(m)).toEqual(R);
  });
});

describe("register checks its config", () => {
  it.each([
    ["null", null],
    ["a string", "a"],
    ["an object without an id", { open: true }],
    ["an empty id", { id: "" }],
    ["a numeric id", { id: 5 }],
  ])("throws a TypeError for %s, before changing anything", (_name, config) => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    expect(() => m.register(config as never)).toThrow(TypeError);
    expect(m.getSnapshot()).toBe(before);
  });

  it("uses the default size without a size", () => {
    const m = setup([{ id: "a", position: { x: 0, y: 0 } }]);
    expect(rectOf(m)).toEqual({ x: 0, y: 0, ...DEFAULT_SIZE });
    expect(DEFAULT_SIZE).toEqual({ width: 480, height: 320 });
  });

  it.each<[string, unknown, Size]>([
    ["a size that is not an object", "big", DEFAULT_SIZE],
    ["a width that does not parse", { width: "abc%", height: 100 }, { width: 480, height: 100 }],
    ["a height without a percent sign", { width: 200, height: "300" }, { width: 200, height: 320 }],
    ["a width that is NaN", { width: NaN, height: 100 }, { width: 480, height: 100 }],
  ])("falls back field by field for %s", (_name, size, expected) => {
    const m = setup([{ id: "a", position: { x: 0, y: 0 }, size: size as never }]);
    expect(rectOf(m)).toMatchObject(expected);
  });

  it("cascades a window whose position is invalid", () => {
    const m = setup([at("a", { position: { x: "left" as never, y: 10 } })]);
    // The first step of the staircase.
    expect(rectOf(m)).toMatchObject({ x: 32, y: 32 });
  });

  it("reads open, title and alwaysOnTop of the wrong kind as not set", () => {
    const m = setup([
      at("a", { open: "yes" as never, title: 5 as never, alwaysOnTop: 1 as never }),
    ]);
    expect(m.getSnapshot().windows.a).toMatchObject({
      open: false,
      title: undefined,
      alwaysOnTop: false,
    });
  });
});

describe("entry points that receive the wrong kind of argument", () => {
  it("ignores an unknown snap zone without ending the window's gesture", () => {
    const m = setup([at("a")]);
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    const before = m.getSnapshot();
    expect(count(m, () => m.snap("a", "middle" as never))).toBe(0);
    expect(m.getSnapshot()).toBe(before);
    expect(m.getSnapshot().gesture).not.toBeNull();
    gesture?.cancel();
  });

  it("ignores geometry actions whose argument is not an object", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const calls = count(m, () => {
      m.moveTo("a", null as never);
      m.moveBy("a", undefined as never);
      m.resizeTo("a", 5 as never);
      m.resizeBy("a", "x" as never);
      m.setRect("a", null as never);
      m.setBounds(null as never);
      m.configure("a", null as never);
      m.setOptions(null as never);
      m.setLayout(null as never);
    });
    expect(calls).toBe(0);
    expect(m.getSnapshot()).toBe(before);
  });

  it("tiles with no gap when the gap is not a number", () => {
    const m = setup([at("a"), at("b")]);
    m.tile("wide" as never);
    expect(rectOf(m, "b")).toEqual({ x: 400, y: 0, width: 400, height: 600 });
  });

  it("does nothing for a pointer that is not a point, or a gesture kind it does not know", () => {
    const m = setup([at("a")]);
    expect(m.beginGesture("a", "move", null as never)).toBeNull();
    expect(m.beginGesture("a", "spin" as never, { x: 1, y: 1 })).toBeNull();
    expect(m.beginGesture("a", null as never, { x: 1, y: 1 })).toBeNull();
    expect(m.beginGesture("a", { resize: "middle" } as never, { x: 1, y: 1 })).toBeNull();
    expect(m.getSnapshot().gesture).toBeNull();
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    const before = m.getSnapshot();
    expect(() => gesture?.update(null as never)).not.toThrow();
    expect(() => gesture?.update({ x: "1" } as never)).not.toThrow();
    expect(m.getSnapshot()).toBe(before);
    expect(m.getRect("a")).toEqual(R);
  });

  it("throws a TypeError for a listener that is not a function", () => {
    const m = setup([at("a")]);
    expect(() => m.subscribe(5 as never)).toThrow(TypeError);
    expect(() => m.subscribeRect("a", null as never)).toThrow(TypeError);
  });
});

describe("lengths and limits from untyped callers", () => {
  it.each<[unknown, number]>([
    ["300", 0],
    ["25%", 200],
    ["%", 0],
    [" %", 0],
    ["1e400%", 0],
    ["12px%", 0],
    [null, 0],
    [Infinity, 0],
  ])("resolves %s against 800 to %s", (value, expected) => {
    expect(resolveLength(value as Length, 800)).toBe(expected);
  });

  it.each([NaN, 0, -1, Infinity, "2"])("drops an aspect ratio of %s", (ratio) => {
    expect(normalizeLimits({ aspectRatio: ratio as never }).aspectRatio).toBeUndefined();
  });

  it("keeps a usable aspect ratio", () => {
    expect(normalizeLimits({ aspectRatio: 1.5 }).aspectRatio).toBe(1.5);
  });
});

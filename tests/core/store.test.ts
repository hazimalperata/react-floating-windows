import { afterEach, describe, expect, it, vi } from "vitest";
import { createWindowManager } from "../../src/core/store";
import type { WindowManagerOptions, WindowConfig } from "../../src/core/manager-types";
import type { Rect, Size } from "../../src/core/types";

const B: Size = { width: 800, height: 600 };
const R: Rect = { x: 100, y: 100, width: 300, height: 200 };

function setup(configs: WindowConfig[] = [], options?: WindowManagerOptions) {
  const manager = createWindowManager(options);
  manager.setBounds(B);
  for (const config of configs) manager.register(config);
  return manager;
}

/** A window of 300 x 200 at `R`, open. */
const at = (id: string, rect: Rect = R): WindowConfig => ({
  id,
  open: true,
  size: { width: rect.width, height: rect.height },
  position: { x: rect.x, y: rect.y },
});

describe("registry and placement", () => {
  it("places a centered window against the bounds", () => {
    const m = setup([
      {
        id: "a",
        size: { width: 400, height: 300 },
        position: { x: "center", y: "center" },
      },
    ]);
    expect(m.getSnapshot().windows.a).toMatchObject({
      rect: { x: 200, y: 150, width: 400, height: 300 },
      placed: true,
      open: false,
      stage: "normal",
    });
  });

  it("resolves percentage sizes and positions", () => {
    const m = setup([
      {
        id: "a",
        size: { width: "50%", height: "50%" },
        position: { x: "25%", y: 0 },
      },
    ]);
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 200, y: 0, width: 400, height: 300 });
  });

  it("cascades windows that have no position", () => {
    const size = { width: 400, height: 300 };
    const m = setup([
      { id: "a", size },
      { id: "b", size },
    ]);
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 32, y: 32 });
    expect(m.getSnapshot().windows.b?.rect).toMatchObject({ x: 64, y: 64 });
  });

  it("places a window registered before the bounds are known at the first measurement", () => {
    const m = createWindowManager();
    m.register({
      id: "a",
      size: { width: 400, height: 300 },
      position: { x: "center", y: "center" },
    });
    expect(m.getSnapshot().windows.a).toMatchObject({
      placed: false,
      rect: { x: 0, y: 0, width: 0, height: 0 },
    });
    m.setBounds(B);
    expect(m.getSnapshot().windows.a).toMatchObject({
      placed: true,
      rect: { x: 200, y: 150, width: 400, height: 300 },
    });
  });

  it("ignores unmeasured bounds", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.setBounds({ width: 0, height: 0 });
    expect(m.getSnapshot()).toBe(before);
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
    expect(listener).not.toHaveBeenCalled();
  });

  it("throws when an id is registered twice", () => {
    const m = setup([at("dup")]);
    expect(() => m.register(at("dup"))).toThrow(/dup/);
  });

  it("removes a window on unregister and restores its state when it registers again", () => {
    const m = setup([at("a"), at("b")]);
    const unregister = m.register({ id: "c", size: { width: 200, height: 150 } });
    m.open("c");
    m.moveTo("c", { x: 300, y: 300 });
    m.maximize("c");
    unregister();
    unregister();
    const state = m.getSnapshot();
    expect(state.windows.c).toBeUndefined();
    expect(state.ids).toEqual(["a", "b"]);
    expect(state.order).toEqual(["a", "b"]);

    m.register({ id: "c", size: { width: 10, height: 10 }, position: { x: 0, y: 0 } });
    expect(m.getSnapshot().windows.c).toMatchObject({
      open: true,
      stage: "maximized",
      rect: { x: 0, y: 0, width: 800, height: 600 },
      restoreRect: { x: 300, y: 300, width: 200, height: 150 },
    });
  });

  it("applies the layout option as windows register", () => {
    const entry = {
      open: true,
      rect: { x: 50, y: 60, width: 200, height: 150 },
      stage: "normal" as const,
      zone: null,
      restoreRect: null,
      prevStage: null,
    };
    const m = setup([{ id: "a", size: { width: 400, height: 300 } }], {
      layout: { version: 1, windows: { a: entry }, order: ["a"], activeId: null },
    });
    expect(m.getSnapshot().windows.a).toMatchObject({ open: true, rect: entry.rect });
  });

  it("does nothing for an unknown id", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.configure("x", { title: "t" });
    m.open("x");
    m.close("x");
    m.toggle("x");
    m.activate("x");
    m.minimize("x");
    m.maximize("x");
    m.toggleMaximize("x");
    m.snap("x", "left");
    m.restore("x");
    m.moveTo("x", { x: 1, y: 1 });
    m.moveBy("x", { x: 1, y: 1 });
    m.resizeTo("x", { width: 1, height: 1 });
    m.resizeBy("x", { width: 1, height: 1 });
    m.setRect("x", R);
    expect(m.getRect("x")).toBeUndefined();
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("order and focus", () => {
  const three = () => setup([at("a"), at("b"), at("c")]);

  it("keeps registration order and activates the last opened window", () => {
    const m = setup(["a", "b", "c"].map((id) => ({ ...at(id), open: false })));
    for (const id of ["a", "b", "c"]) m.open(id);
    expect(m.getSnapshot().order).toEqual(["a", "b", "c"]);
    expect(m.getSnapshot().activeId).toBe("c");
  });

  it("raises a window on activate and does nothing the second time", () => {
    const m = three();
    m.activate("a");
    expect(m.getSnapshot().order).toEqual(["b", "c", "a"]);
    expect(m.getSnapshot().activeId).toBe("a");
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.activate("a");
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("moves focus on when the active window closes", () => {
    const m = three();
    m.activate("a");
    m.close("a");
    expect(m.getSnapshot().activeId).toBe("c");
    m.close("c");
    m.close("b");
    expect(m.getSnapshot().activeId).toBeNull();
  });

  it("does not activate a closed or minimized window", () => {
    const m = setup([at("a"), { ...at("b"), open: false }]);
    m.activate("b");
    expect(m.getSnapshot().activeId).toBe("a");
    m.open("b");
    m.minimize("b");
    m.activate("b");
    expect(m.getSnapshot().activeId).toBe("a");
  });

  it("keeps always-on-top windows above the others", () => {
    const m = setup([at("a"), { ...at("b"), alwaysOnTop: true }, at("c")]);
    expect(m.getSnapshot().order).toEqual(["a", "c", "b"]);
    m.activate("a");
    expect(m.getSnapshot().order).toEqual(["c", "a", "b"]);
    expect(m.getSnapshot().activeId).toBe("a");
  });

  it("moves a window into the top band when alwaysOnTop is configured", () => {
    const m = three();
    m.configure("a", { alwaysOnTop: true });
    expect(m.getSnapshot().order).toEqual(["b", "c", "a"]);
    expect(m.getSnapshot().windows.a?.alwaysOnTop).toBe(true);
  });

  it("toggles a window open and closed", () => {
    const m = setup([{ ...at("a"), open: false }]);
    m.toggle("a");
    expect(m.getSnapshot().windows.a?.open).toBe(true);
    m.toggle("a");
    expect(m.getSnapshot().windows.a?.open).toBe(false);
  });

  it("toggles a minimized open window back into view and focuses it, instead of closing it", () => {
    const m = setup([at("a"), at("b")]);
    m.maximize("a");
    m.minimize("a");
    expect(m.getSnapshot().activeId).toBe("b");
    m.toggle("a");
    expect(m.getSnapshot().windows.a).toMatchObject({ open: true, stage: "maximized" });
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getSnapshot().order.at(-1)).toBe("a");
    // Shown again, so the next toggle closes it.
    m.toggle("a");
    expect(m.getSnapshot().windows.a?.open).toBe(false);
  });
});

describe("stages", () => {
  const FULL: Rect = { x: 0, y: 0, width: 800, height: 600 };

  it("maximizes and restores", () => {
    const m = setup([at("a")]);
    m.maximize("a");
    expect(m.getSnapshot().windows.a).toMatchObject({
      rect: FULL,
      stage: "maximized",
      restoreRect: R,
    });
    m.restore("a");
    expect(m.getSnapshot().windows.a).toMatchObject({
      rect: R,
      stage: "normal",
      restoreRect: null,
    });
  });

  it("toggles maximize back to the original rectangle", () => {
    const m = setup([at("a")]);
    m.toggleMaximize("a");
    m.toggleMaximize("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
  });

  it("snaps and keeps the first restore rectangle through further stage changes", () => {
    const m = setup([at("a")]);
    m.snap("a", "left");
    expect(m.getSnapshot().windows.a).toMatchObject({
      rect: { x: 0, y: 0, width: 400, height: 600 },
      stage: "snapped",
      zone: "left",
      restoreRect: R,
    });
    m.snap("a", "right");
    expect(m.getSnapshot().windows.a?.restoreRect).toEqual(R);
    m.maximize("a");
    expect(m.getSnapshot().windows.a?.restoreRect).toEqual(R);
    m.restore("a");
    expect(m.getSnapshot().windows.a).toMatchObject({ rect: R, stage: "normal", zone: null });
  });

  it("remembers the stage a window was minimized from", () => {
    const m = setup([at("a")]);
    m.maximize("a");
    m.minimize("a");
    expect(m.getSnapshot().windows.a).toMatchObject({ stage: "minimized", prevStage: "maximized" });
    m.restore("a");
    expect(m.getSnapshot().windows.a).toMatchObject({ stage: "maximized", rect: FULL });
    m.restore("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
  });

  it("moves focus to the topmost other open window when the active one minimizes", () => {
    const m = setup([at("a"), at("b"), at("c")]);
    m.minimize("c");
    expect(m.getSnapshot().activeId).toBe("b");
    m.minimize("b");
    m.minimize("a");
    expect(m.getSnapshot().activeId).toBeNull();
  });

  it("restores a minimized window to its previous stage and activates it on open", () => {
    const m = setup([at("a"), at("b")]);
    m.maximize("a");
    m.minimize("a");
    m.open("a");
    expect(m.getSnapshot().windows.a?.stage).toBe("maximized");
    expect(m.getSnapshot().activeId).toBe("a");
  });

  it("ignores stage actions that change nothing", () => {
    const m = setup([at("a")]);
    m.restore("a");
    m.maximize("a");
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.maximize("a");
    expect(m.getSnapshot()).toBe(before);
    m.minimize("a");
    const minimized = m.getSnapshot();
    m.minimize("a");
    expect(m.getSnapshot()).toBe(minimized);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("re-fits maximized and snapped windows when the bounds grow", () => {
    const m = setup([at("a"), at("b")]);
    m.maximize("a");
    m.snap("b", "right");
    m.setBounds({ width: 1000, height: 700 });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 1000, height: 700 });
    expect(m.getSnapshot().windows.b?.rect).toEqual({ x: 500, y: 0, width: 500, height: 700 });
    expect(m.getSnapshot().windows.b?.restoreRect).toEqual(R);
  });

  it("pulls a normal window back inside shrinking bounds", () => {
    const m = setup([at("a")], { keepInBounds: "full" });
    m.setBounds({ width: 300, height: 250 });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 50, width: 300, height: 200 });
  });

  it("only keeps the title bar reachable with keepInBounds titlebar", () => {
    const m = setup([at("a")], { keepInBounds: "titlebar" });
    m.setBounds({ width: 300, height: 250 });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 100, y: 100, width: 300, height: 200 });
  });

  it("re-fits windows when keepInBounds changes", () => {
    const m = setup([at("a")], { keepInBounds: "titlebar" });
    m.setBounds({ width: 300, height: 250 });
    m.setOptions({ keepInBounds: "full" });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 50, width: 300, height: 200 });
  });
});

describe("programmatic geometry", () => {
  it("clamps moveTo to the bounds", () => {
    const m = setup([at("a")], { keepInBounds: "full" });
    m.moveTo("a", { x: 900, y: -50 });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 500, y: 0 });
  });

  it("moves by a delta", () => {
    const m = setup([at("a")]);
    m.moveBy("a", { x: 10, y: -10 });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 110, y: 90 });
  });

  it("respects the size limits when resizing", () => {
    const m = setup([at("a")]);
    m.resizeTo("a", { width: 50, height: 50 });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ width: 120, height: 80 });
    m.setRect("a", R);
    m.resizeBy("a", { width: 100, height: 0 });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ width: 400, height: 200 });
  });

  it("leaves a maximized stage when the rectangle is set", () => {
    const m = setup([at("a")]);
    m.maximize("a");
    m.setRect("a", R);
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "normal",
      restoreRect: null,
      zone: null,
      rect: R,
    });
  });

  it("changes the rectangle of a minimized window without leaving the stage", () => {
    const m = setup([at("a")]);
    m.minimize("a");
    m.moveTo("a", { x: 10, y: 10 });
    expect(m.getSnapshot().windows.a).toMatchObject({ stage: "minimized", rect: { x: 10, y: 10 } });
  });

  it("ignores non-finite numbers and negative sizes", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.moveTo("a", { x: NaN, y: 0 });
    m.moveBy("a", { x: 0, y: Infinity });
    m.resizeTo("a", { width: -10, height: 100 });
    m.resizeBy("a", { width: NaN, height: 0 });
    m.setRect("a", { x: 0, y: 0, width: Infinity, height: 100 });
    m.setRect("a", { x: 0, y: 0, width: 100, height: -1 });
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("grows a window to a newly configured minimum size", () => {
    const m = setup([at("a")]);
    m.configure("a", { minSize: { width: 350, height: 250 } });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ width: 350, height: 250 });
  });

  it("calls rectangle listeners for their own window only, until unsubscribed", () => {
    const m = setup([at("a"), at("b")]);
    const onA = vi.fn();
    const onB = vi.fn();
    const stop = m.subscribeRect("a", onA);
    m.subscribeRect("b", onB);
    m.moveTo("a", { x: 10, y: 20 });
    expect(onA).toHaveBeenCalledWith({ x: 10, y: 20, width: 300, height: 200 });
    expect(onB).not.toHaveBeenCalled();
    expect(m.getRect("a")).toEqual({ x: 10, y: 20, width: 300, height: 200 });
    stop();
    m.moveTo("a", { x: 30, y: 30 });
    expect(onA).toHaveBeenCalledTimes(1);
  });

  it("calls the rectangle listener before the state listener", () => {
    const m = setup([at("a")]);
    const calls: string[] = [];
    m.subscribe(() => calls.push("state"));
    m.subscribeRect("a", () => calls.push("rect"));
    m.moveTo("a", { x: 10, y: 20 });
    expect(calls).toEqual(["rect", "state"]);
  });

  it("notifies once per changing action and keeps untouched windows identical", () => {
    const m = setup([at("a"), at("b")]);
    const listener = vi.fn();
    m.subscribe(listener);
    const before = m.getSnapshot();
    m.moveTo("a", { x: 10, y: 10 });
    const after = m.getSnapshot();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(after).not.toBe(before);
    expect(after.windows.b).toBe(before.windows.b);
    expect(after.windows.a).not.toBe(before.windows.a);
    m.moveTo("a", { x: 10, y: 10 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(m.getSnapshot()).toBe(after);
  });
});

/** Every number found anywhere in a value. */
function numbersIn(value: unknown): number[] {
  if (typeof value === "number") return [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(numbersIn);
}

describe("layout entries from options", () => {
  const entry = {
    open: true,
    rect: { x: 50, y: 60, width: 200, height: 150 },
    stage: "normal" as const,
    zone: null,
    restoreRect: null,
    prevStage: null,
  };
  const size = { width: 400, height: 300 };

  it("drops invalid entries and places those windows from their config", () => {
    const m = setup([], {
      layout: { version: 1, windows: { a: {} as never, b: entry }, order: [], activeId: null },
    });
    expect(() => {
      m.register({ id: "a", size, position: { x: 10, y: 10 } });
      m.register({ id: "b", size });
    }).not.toThrow();
    const { windows } = m.getSnapshot();
    expect(windows.a).toMatchObject({
      open: false,
      rect: { x: 10, y: 10, width: 400, height: 300 },
    });
    expect(windows.b).toMatchObject({ open: true, rect: entry.rect });
    expect(numbersIn(m.getSnapshot()).some(Number.isNaN)).toBe(false);
  });

  it("never stores the consumer's objects in a snapshot", () => {
    const m = setup([{ id: "b", size }], {
      layout: { version: 1, windows: { b: entry }, order: [], activeId: null },
    });
    expect(m.getSnapshot().windows.b?.rect).not.toBe(entry.rect);
  });

  it("ignores a layout that is not an object or has no plain windows object", () => {
    for (const layout of [
      null,
      "x",
      3,
      { version: 1, windows: null },
      { version: 1, windows: [] },
    ]) {
      const m = setup([{ id: "a", size }], { layout: layout as never });
      expect(m.getSnapshot().windows.a?.open).toBe(false);
    }
  });

  it("ignores a layout of another version", () => {
    const m = setup([{ id: "b", size }], {
      layout: { version: 2, windows: { b: entry }, order: [], activeId: null },
    });
    expect(m.getSnapshot().windows.b?.open).toBe(false);
  });

  it("applies a layout entry to one registration only", () => {
    const m = setup([], {
      layout: { version: 1, windows: { b: entry }, order: [], activeId: null },
    });
    const unregister = m.register({ id: "b", size });
    m.moveTo("b", { x: 300, y: 300 });
    unregister();
    m.register({ id: "b", size });
    // The second registration reads what the first left behind, not the layout again.
    expect(m.getSnapshot().windows.b?.rect).toMatchObject({ x: 300, y: 300 });
  });
});

describe("pending entries", () => {
  const size = { width: 300, height: 200 };

  it("is consumed by one registration and replaced by the next unregister", () => {
    const m = setup([]);
    const first = m.register({ id: "a", size, position: { x: 100, y: 100 }, open: true });
    m.moveTo("a", { x: 200, y: 200 });
    first();
    const second = m.register({ id: "a", size, position: { x: 0, y: 0 } });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 200, y: 200 });
    m.moveTo("a", { x: 250, y: 250 });
    second();
    // A stale first entry would put the window back at 200.
    m.register({ id: "a", size, position: { x: 0, y: 0 } });
    expect(m.getSnapshot().windows.a).toMatchObject({ open: true, rect: { x: 250, y: 250 } });
  });
});

describe("guards", () => {
  const size = { width: 300, height: 200 };

  it("rejects bounds that are not finite and positive", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.setBounds({ width: Infinity, height: 100 });
    m.setBounds({ width: NaN, height: 100 });
    m.setBounds({ width: 0, height: 0 });
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("ignores invalid limits in configure", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.configure("a", { minSize: { width: NaN, height: 80 } });
    m.configure("a", { maxSize: { width: -5, height: 80 } });
    m.configure("a", { aspectRatio: -1 });
    m.configure("a", { aspectRatio: 0 });
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("accepts an infinite maximum", () => {
    const m = setup([at("a")]);
    m.configure("a", { maxSize: { width: Infinity, height: Infinity } });
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
  });

  it("ignores invalid limits in the register config", () => {
    const m = setup([
      {
        id: "a",
        size,
        position: { x: 0, y: 0 },
        minSize: { width: NaN, height: 10 },
        aspectRatio: -2,
      },
    ]);
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 300, height: 200 });
  });

  it("does not hand out a mutable empty rectangle", () => {
    const m = createWindowManager();
    m.register({ id: "a", size });
    expect(Object.isFrozen(m.getSnapshot().windows.a?.rect)).toBe(true);
  });
});

describe("rectangle listeners and unregister", () => {
  it("keeps a rectangle listener across unregister and register", () => {
    const m = setup([]);
    const listener = vi.fn();
    const size = { width: 300, height: 200 };
    m.subscribeRect("a", listener);
    const stop = m.register({ id: "a", size, position: { x: 0, y: 0 } });
    stop();
    m.register({ id: "a", size, position: { x: 0, y: 0 } });
    listener.mockClear();
    m.moveTo("a", { x: 50, y: 50 });
    expect(listener).toHaveBeenCalledWith({ x: 50, y: 50, width: 300, height: 200 });
  });

  it("accepts a listener for an id that is not registered yet", () => {
    const m = setup([]);
    const listener = vi.fn();
    m.subscribeRect("late", listener);
    m.register({ id: "late", size: { width: 300, height: 200 }, position: { x: 5, y: 5 } });
    expect(listener).toHaveBeenCalledWith({ x: 5, y: 5, width: 300, height: 200 });
  });
});

describe("resolutions without a test so far", () => {
  const size = { width: 300, height: 200 };

  it("ignores geometry and stage actions on an unplaced window", () => {
    const m = createWindowManager();
    m.register({ id: "a", size, open: true });
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.moveTo("a", { x: 1, y: 1 });
    m.moveBy("a", { x: 1, y: 1 });
    m.resizeTo("a", { width: 200, height: 200 });
    m.resizeBy("a", { width: 1, height: 1 });
    m.setRect("a", R);
    m.maximize("a");
    m.toggleMaximize("a");
    m.snap("a", "left");
    m.minimize("a");
    m.restore("a");
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("makes a window that registers open the active one", () => {
    const m = setup([at("a"), at("b")]);
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("activates a window restored from minimized", () => {
    const m = setup([at("a"), at("b")]);
    m.minimize("a");
    m.restore("a");
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getSnapshot().order).toEqual(["b", "a"]);
  });

  it("notifies once for title and snap changes", () => {
    const m = setup([at("a")]);
    const listener = vi.fn();
    m.subscribe(listener);
    m.configure("a", { title: "Notes", snap: false });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(m.getSnapshot().windows.a?.title).toBe("Notes");
    m.configure("a", { snap: { grid: 8 } });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("keeps the minimized stage when a minimized window is closed", () => {
    const m = setup([at("a")]);
    m.minimize("a");
    m.close("a");
    expect(m.getSnapshot().windows.a).toMatchObject({ open: false, stage: "minimized" });
    m.open("a");
    expect(m.getSnapshot().windows.a?.stage).toBe("normal");
  });

  it("keeps the snapshot and stays quiet when unmeasured bounds arrive after measured ones", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.setBounds({ width: 0, height: 0 });
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("limits that are not numbers", () => {
  it("ignores limits that hold strings, and clears with null what was never set, quietly", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    expect(() => {
      m.configure("a", { maxSize: null });
      m.configure("a", { maxSize: { width: "5" as never, height: 80 } });
      m.configure("a", { minSize: null });
      m.configure("a", { minSize: { width: "5" as never, height: 80 } });
      m.configure("a", { aspectRatio: "2" as never });
    }).not.toThrow();
    expect(m.getSnapshot()).toBe(before);
  });

  it("ignores such limits at registration too", () => {
    const m = setup([]);
    expect(() =>
      m.register({
        id: "a",
        open: true,
        size: { width: 300, height: 200 },
        minSize: null,
        maxSize: { width: "5" as never, height: 80 },
      }),
    ).not.toThrow();
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ width: 300, height: 200 });
  });
});

/** Takes over the host's microtask queue, so that an error reported out of band can be inspected. */
function captureReports(): (() => void)[] {
  const queued: (() => void)[] = [];
  vi.spyOn(globalThis, "queueMicrotask").mockImplementation((callback) => {
    queued.push(callback);
  });
  return queued;
}

describe("listeners that run actions or throw", () => {
  afterEach(() => vi.restoreAllMocks());

  const two = () => setup([at("a"), at("b", { x: 500, y: 100, width: 200, height: 200 })]);

  it("does not hand a stale rectangle to a later listener of another window", () => {
    const m = two();
    const got: Rect[] = [];
    m.subscribeRect("a", () => m.moveTo("b", { x: 10, y: 10 }));
    m.subscribeRect("b", (rect) => got.push(rect));
    m.tile();
    expect(got.at(-1)).toEqual(m.getRect("b"));
    expect(m.getRect("b")?.x).toBe(10);
  });

  it("does not hand a stale rectangle to a later listener of the same window", () => {
    const m = two();
    const got: Rect[] = [];
    let moved = false;
    m.subscribeRect("a", () => {
      if (moved) return;
      moved = true;
      m.moveTo("a", { x: 20, y: 20 });
    });
    m.subscribeRect("a", (rect) => got.push(rect));
    m.tile();
    expect(got).toEqual([m.getRect("a")]);
    expect(m.getRect("a")?.x).toBe(20);
  });

  it("calls every state listener when one throws, then reports the first error out of band", () => {
    const m = two();
    const reports = captureReports();
    const first = new Error("first");
    const later = vi.fn();
    m.subscribe(() => {
      throw first;
    });
    m.subscribe(() => {
      throw new Error("second");
    });
    m.subscribe(later);
    expect(() => m.activate("a")).not.toThrow();
    expect(later).toHaveBeenCalledTimes(1);
    expect(m.getSnapshot().activeId).toBe("a");
    expect(reports).toHaveLength(1);
    expect(() => reports[0]?.()).toThrow(first);
  });

  it("calls every rectangle listener when one throws, then the state listeners, then reports", () => {
    const m = two();
    const reports = captureReports();
    const first = new Error("rect");
    const later = vi.fn();
    const states = vi.fn();
    m.subscribeRect("a", () => {
      throw first;
    });
    m.subscribeRect("a", later);
    m.subscribe(states);
    expect(() => m.moveTo("a", { x: 0, y: 0 })).not.toThrow();
    expect(reports).toHaveLength(1);
    expect(() => reports[0]?.()).toThrow(first);
    expect(later).toHaveBeenCalledWith({ x: 0, y: 0, width: 300, height: 200 });
    expect(states).toHaveBeenCalledTimes(1);
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 0, y: 0 });
  });

  it("reports an error from a rectangle listener of a gesture frame after the frame is done", () => {
    const m = setup([at("a")], { snap: { zones: true } });
    const reports = captureReports();
    m.maximize("a");
    const gesture = m.beginGesture("a", "move", { x: 400, y: 10 });
    m.subscribeRect("a", () => {
      throw new Error("frame");
    });
    expect(() => gesture?.update({ x: 400, y: 200 })).not.toThrow();
    expect(reports).toHaveLength(1);
    expect(() => reports[0]?.()).toThrow("frame");
    // The tear-off was still written: the window is a normal one under the pointer.
    expect(m.getSnapshot().windows.a?.stage).toBe("normal");
    expect(m.getSnapshot().gesture).not.toBeNull();
  });

  it("does not call a listener that was unsubscribed during the round", () => {
    const m = two();
    const later = vi.fn();
    const laterRect = vi.fn();
    let stopLater: () => void = () => undefined;
    let stopLaterRect: () => void = () => undefined;
    m.subscribe(() => stopLater());
    stopLater = m.subscribe(later);
    m.subscribeRect("a", () => stopLaterRect());
    stopLaterRect = m.subscribeRect("a", laterRect);
    m.moveTo("a", { x: 0, y: 0 });
    expect(later).not.toHaveBeenCalled();
    expect(laterRect).not.toHaveBeenCalled();
  });

  it("does not call a later listener again for a round a nested action already replaced", () => {
    const m = two();
    const later = vi.fn();
    let nested = false;
    m.subscribe(() => {
      if (nested) return;
      nested = true;
      m.activate("b");
    });
    m.subscribe(later);
    m.activate("a");
    expect(later).toHaveBeenCalledTimes(1);
    expect(m.getSnapshot().activeId).toBe("b");
  });
});

describe("reveal", () => {
  function revealSetup() {
    const m = setup([at("a")]);
    m.setBounds({ width: 1000, height: 600 });
    const listener = vi.fn();
    m.subscribe(listener);
    return { m, listener };
  }

  it("lets a window leave the area by default and brings it back", () => {
    const { m, listener } = revealSetup();
    expect(m.getOptions().keepInBounds).toBe("titlebar");
    m.moveTo("a", { x: 700, y: 500 });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 700, y: 500, width: 300, height: 200 });
    listener.mockClear();
    m.reveal("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 700, y: 400, width: 300, height: 200 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("shrinks a window that is larger than the area", () => {
    const { m } = revealSetup();
    m.setRect("a", { x: 0, y: 0, width: 1200, height: 800 });
    m.reveal("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 1000, height: 600 });
  });

  it("keeps the snapshot of a window that is already inside", () => {
    const { m, listener } = revealSetup();
    const before = m.getSnapshot();
    m.reveal("a");
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("does nothing for a snapped, maximized or minimized window or an unknown id", () => {
    const { m, listener } = revealSetup();
    m.snap("a", "left");
    listener.mockClear();
    let before = m.getSnapshot();
    m.reveal("a");
    expect(m.getSnapshot()).toBe(before);
    m.maximize("a");
    listener.mockClear();
    before = m.getSnapshot();
    m.reveal("a");
    expect(m.getSnapshot()).toBe(before);
    m.minimize("a");
    listener.mockClear();
    before = m.getSnapshot();
    m.reveal("a");
    m.reveal("missing");
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("does nothing during the window's own gesture", () => {
    const { m } = revealSetup();
    const gesture = m.beginGesture("a", "move", { x: 150, y: 150 });
    gesture?.update({ x: 850, y: 550 });
    const live = m.getRect("a");
    const before = m.getSnapshot();
    m.reveal("a");
    expect(m.getSnapshot()).toBe(before);
    expect(m.getRect("a")).toEqual(live);
    gesture?.cancel();
  });

  it("does nothing for a window that is not placed yet", () => {
    const m = createWindowManager();
    m.register(at("a"));
    expect(m.getSnapshot().windows.a?.placed).toBe(false);
    const before = m.getSnapshot();
    m.reveal("a");
    expect(m.getSnapshot()).toBe(before);
  });
});

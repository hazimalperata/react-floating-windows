import { afterEach, describe, expect, it, vi } from "vitest";
import { createWindowManager } from "../../src/core/store";
import type { Layout, WindowConfig, WindowManagerOptions } from "../../src/core/manager-types";
import type { Rect, Size } from "../../src/core/types";

// The residuals the re-review of the fix wave left: one block per item (R1 to R5).

const B: Size = { width: 800, height: 600 };
const R: Rect = { x: 100, y: 100, width: 300, height: 200 };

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

afterEach(() => vi.restoreAllMocks());

/** Takes over the host's microtask queue, so that an error reported out of band can be inspected. */
function captureReports(): (() => void)[] {
  const queued: (() => void)[] = [];
  vi.spyOn(globalThis, "queueMicrotask").mockImplementation((callback) => {
    queued.push(callback);
  });
  return queued;
}

describe("R1: a degenerate limit does not wedge the manager", () => {
  it("ignores an aspect ratio no rectangle could have, and keeps fitting every window", () => {
    const m = setup([at("a")]);
    m.configure("a", { aspectRatio: 1e-320 });
    m.setBounds({ width: 900, height: 700 });
    expect(m.getSnapshot().bounds).toEqual({ width: 900, height: 700 });
    m.register(at("b", { x: 0, y: 0, width: 200, height: 100 }));
    expect(m.getSnapshot().ids).toEqual(["a", "b"]);
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
  });

  it("registers a window whose ratio is out of range, without a ratio, and returns its function", () => {
    const m = setup([]);
    const unregister = m.register(at("a", R, { aspectRatio: 1e-320 }));
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
    expect(typeof unregister).toBe("function");
    unregister();
    expect(m.getSnapshot().ids).toEqual([]);
  });

  it.each([
    [1e-6, true],
    [1e6, true],
    [1e-7, false],
    [1e7, false],
    [Infinity, false],
  ])("takes an aspect ratio of %s: %s", (aspectRatio, taken) => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    m.configure("a", { aspectRatio });
    expect(m.getSnapshot() === before).toBe(!taken);
  });

  it("ends a move gesture on commit even when a degenerate limit arrived meanwhile", () => {
    const m = setup([at("a")]);
    const gesture = m.beginGesture("a", "move", { x: 150, y: 150 });
    gesture?.update({ x: 250, y: 250 });
    m.configure("a", { aspectRatio: 1e-320 });
    gesture?.commit();
    const s = m.getSnapshot();
    expect(s.gesture).toBeNull();
    expect(m.getRect("a")).toEqual(s.windows.a?.rect);
  });

  it("ends a move gesture on cancel even when a degenerate limit arrived meanwhile", () => {
    const m = setup([at("a")]);
    const gesture = m.beginGesture("a", "move", { x: 150, y: 150 });
    gesture?.update({ x: 250, y: 250 });
    m.configure("a", { aspectRatio: 1e-320 });
    gesture?.cancel();
    const s = m.getSnapshot();
    expect(s.gesture).toBeNull();
    expect(s.windows.a?.rect).toEqual(R);
    expect(m.getRect("a")).toEqual(R);
  });

  // In titlebar mode a width is not capped by the bounds, and a ratio of 0.001 turns a width of
  // 1e308 into an infinite height: the one way left to make a fit overflow.
  const huge = {
    open: true,
    rect: { x: 0, y: 0, width: 1e308, height: 1 },
    stage: "normal",
    zone: null,
    restoreRect: null,
    prevStage: null,
  } as const;
  const withHuge = () => {
    const m = setup([], {
      keepInBounds: "titlebar",
      layout: { version: 1, windows: { a: huge }, order: ["a"], activeId: null },
    });
    m.register(at("a"));
    m.register(at("b", { x: 500, y: 100, width: 200, height: 200 }));
    return m;
  };

  it("keeps the previous rectangle of one unsound window and applies the rest of the action", () => {
    const m = withHuge();
    const states = vi.fn();
    m.subscribe(states);
    const before = m.getSnapshot().windows.a?.rect;
    m.configure("a", { title: "kept", aspectRatio: 0.001 });
    const a = m.getSnapshot().windows.a;
    expect(a?.title).toBe("kept");
    expect(a?.rect).toBe(before);
    expect(states).toHaveBeenCalledTimes(1);
  });

  it("does not drop a resize of the surface for the window that cannot be fitted", () => {
    const m = withHuge();
    m.configure("a", { aspectRatio: 0.001 });
    m.setBounds({ width: 900, height: 700 });
    expect(m.getSnapshot().bounds).toEqual({ width: 900, height: 700 });
    m.moveTo("b", { x: 10, y: 10 });
    expect(m.getSnapshot().windows.b?.rect).toMatchObject({ x: 10, y: 10 });
    m.register(at("c", { x: 0, y: 0, width: 200, height: 100 }));
    expect(m.getSnapshot().ids).toEqual(["a", "b", "c"]);
  });
});

describe("R2: a listener's error never changes what an action returns", () => {
  it("returns the unregister function from register when a state listener throws", () => {
    const m = setup([at("a")]);
    const reports = captureReports();
    const error = new Error("listener");
    m.subscribe(() => {
      throw error;
    });
    const unregister = m.register(at("b", { x: 0, y: 0, width: 200, height: 100 }));
    expect(typeof unregister).toBe("function");
    expect(m.getSnapshot().ids).toEqual(["a", "b"]);
    expect(reports).toHaveLength(1);
    expect(() => reports[0]?.()).toThrow(error);
    unregister();
    expect(m.getSnapshot().ids).toEqual(["a"]);
  });

  it("returns the unregister function from register when a rectangle listener throws", () => {
    const m = setup([]);
    const reports = captureReports();
    m.subscribeRect("a", () => {
      throw new Error("rect");
    });
    const unregister = m.register(at("a"));
    expect(typeof unregister).toBe("function");
    expect(reports).toHaveLength(1);
    expect(() => m.register(at("a"))).toThrow(/already registered/);
  });

  it("reports an error that a listener of a gesture frame threw to nobody's action", () => {
    const m = setup([at("a")]);
    const reports = captureReports();
    const gesture = m.beginGesture("a", "move", { x: 150, y: 150 });
    const second = vi.fn();
    m.subscribeRect("a", () => {
      throw new Error("frame");
    });
    m.subscribeRect("a", second);
    expect(() => gesture?.update({ x: 250, y: 250 })).not.toThrow();
    expect(second).toHaveBeenCalledTimes(1);
    expect(reports.length).toBeGreaterThan(0);
  });

  it("does not hand a listener of a nested action another listener's error", () => {
    const m = setup([at("a"), at("b", { x: 500, y: 100, width: 200, height: 200 })]);
    const reports = captureReports();
    let nested: unknown = null;
    m.subscribeRect("a", () => {
      throw new Error("from a");
    });
    m.subscribeRect("a", () => {
      try {
        m.moveTo("b", { x: 10, y: 10 });
      } catch (error) {
        nested = error;
      }
    });
    m.moveTo("a", { x: 0, y: 0 });
    expect(nested).toBeNull();
    expect(reports).toHaveLength(1);
  });

  it("reports through a rejected promise where queueMicrotask does not exist", () => {
    vi.stubGlobal("queueMicrotask", undefined);
    const rejected = vi.spyOn(Promise, "reject").mockReturnValue(Promise.resolve());
    try {
      const m = setup([at("a")]);
      const error = new Error("late");
      m.subscribe(() => {
        throw error;
      });
      m.activate("a");
      m.moveTo("a", { x: 0, y: 0 });
      expect(rejected).toHaveBeenCalledWith(error);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("R3: a maximized entry without a restoreRect restores to its own rectangle", () => {
  const entry = (extra: Record<string, unknown>) => ({
    open: true,
    rect: { x: 50, y: 60, width: 300, height: 200 },
    stage: "maximized",
    zone: null,
    restoreRect: null,
    prevStage: null,
    ...extra,
  });
  const layout = (e: unknown): Layout =>
    ({ version: 1, windows: { a: e }, order: ["a"], activeId: null }) as Layout;

  it("on setLayout of a registered window", () => {
    const m = setup([at("a")]);
    m.setLayout(layout(entry({})));
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, ...B });
    m.restore("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 50, y: 60, width: 300, height: 200 });
  });

  it("on the layout option", () => {
    const m = setup([at("a")], { layout: layout(entry({})) });
    m.restore("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 50, y: 60, width: 300, height: 200 });
  });

  it("for a snapped entry, and for a minimized one that came from the snapped stage", () => {
    const m = setup([at("a")]);
    m.setLayout(layout(entry({ stage: "snapped", zone: "left" })));
    m.restore("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 50, y: 60, width: 300, height: 200 });
    m.setLayout(layout(entry({ stage: "minimized", prevStage: "maximized" })));
    m.restore("a");
    expect(m.getSnapshot().windows.a?.stage).toBe("maximized");
    m.restore("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 50, y: 60, width: 300, height: 200 });
  });
});

describe("R4: setLayout, a running gesture and the pending focus", () => {
  it("leaves a running gesture alone when the layout would change nothing", () => {
    const m = setup([at("a"), at("b", { x: 500, y: 100, width: 200, height: 200 })]);
    const gesture = m.beginGesture("a", "move", { x: 150, y: 150 });
    gesture?.update({ x: 250, y: 250 });
    const before = m.getSnapshot();
    const live = m.getRect("a");
    const calls = vi.fn();
    m.subscribe(calls);
    m.setLayout(m.getLayout());
    expect(m.getSnapshot()).toBe(before);
    expect(m.getSnapshot().gesture).not.toBeNull();
    expect(m.getRect("a")).toBe(live);
    expect(calls).not.toHaveBeenCalled();
    gesture?.commit();
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 200, y: 200 });
  });

  it("still ends a running gesture when the layout changes something", () => {
    const m = setup([at("a")]);
    const gesture = m.beginGesture("a", "move", { x: 150, y: 150 });
    const layout = m.getLayout();
    m.setLayout({
      ...layout,
      windows: { a: { ...layout.windows.a, rect: { x: 0, y: 0, width: 300, height: 200 } } },
    } as Layout);
    expect(m.getSnapshot().gesture).toBeNull();
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 0, y: 0 });
    gesture?.update({ x: 400, y: 400 });
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 0, y: 0 });
  });

  it("keeps the focus a layout option waits to give across a getLayout and setLayout round trip", () => {
    const layout: Layout = {
      version: 1,
      windows: {
        p: {
          open: true,
          rect: R,
          stage: "normal",
          zone: null,
          restoreRect: null,
          prevStage: null,
        },
      },
      order: ["p"],
      activeId: "p",
    };
    const m = setup([at("a", R, { open: false })], { layout });
    expect(m.getLayout().activeId).toBe("p");
    m.setLayout(m.getLayout());
    m.register(at("p"));
    expect(m.getSnapshot().activeId).toBe("p");
  });
});

describe("R5: small items", () => {
  it("does not snap a resize onto the whole surface for a grid that overflows", () => {
    const m = setup([at("a")], { snap: { grid: 1e-320 } });
    const gesture = m.beginGesture("a", { resize: "right" }, { x: 400, y: 200 });
    gesture?.update({ x: 450, y: 200 });
    expect(m.getRect("a")).toEqual({ ...R, width: 350 });
  });

  it("forgets a window that never had a rectangle when it unregisters", () => {
    const m = createWindowManager();
    m.register(at("b"));
    const unregister = m.register(at("a"));
    unregister();
    expect(m.getLayout().windows).toEqual({});
    m.setBounds(B);
    // Nothing was remembered, so it registers as a new window and takes focus.
    m.register(at("a"));
    expect(m.getSnapshot().activeId).toBe("a");
  });
});

describe("R6: the store exposes its options", () => {
  it("returns the resolved options, frozen, without the layout", () => {
    const m = setup([], {
      snap: { grid: 20, threshold: NaN },
      cascadeOffset: -5,
      layoutVersion: 4,
      layout: { version: 4, windows: {}, order: [], activeId: null },
    });
    const options = m.getOptions();
    expect(options).toEqual({
      keepInBounds: "titlebar",
      grabArea: { width: 64, height: 32 },
      snap: {
        edges: false,
        windows: false,
        zones: false,
        grid: 20,
        threshold: 12,
        linkedResize: true,
      },
      cascadeOffset: 32,
      layoutVersion: 4,
    });
    expect(Object.isFrozen(options)).toBe(true);
    expect(Object.isFrozen(options.snap)).toBe(true);
    expect(Object.isFrozen(options.grabArea)).toBe(true);
    expect("layout" in options).toBe(false);
  });

  it("keeps the identity of the options until setOptions changes something", () => {
    const m = setup([], { snap: { grid: 20 } });
    const first = m.getOptions();
    expect(m.getOptions()).toBe(first);
    m.setOptions({ snap: { grid: 20 }, cascadeOffset: first.cascadeOffset });
    m.setOptions({ keepInBounds: "nonsense" as never });
    expect(m.getOptions()).toBe(first);
    m.setOptions({ snap: { grid: 10 } });
    const second = m.getOptions();
    expect(second).not.toBe(first);
    expect(second.snap.grid).toBe(10);
    expect(first.snap.grid).toBe(20);
  });

  it("reflects a window's own snap override in getSnap, and falls back when it is cleared", () => {
    const m = setup([at("a"), at("b")], { snap: { grid: 20 } });
    const manager = m.getOptions().snap;
    expect(m.getSnap("a")).toBe(manager);
    expect(m.getSnap("unknown")).toBe(manager);
    m.configure("a", { snap: { grid: 5, zones: false } });
    expect(m.getSnap("a")).toEqual({ ...manager, grid: 5, zones: false });
    expect(Object.isFrozen(m.getSnap("a"))).toBe(true);
    expect(m.getSnap("b")).toBe(manager);
    m.configure("a", { snap: null });
    expect(m.getSnap("a")).toBe(manager);
    m.configure("a", { snap: false });
    expect(m.getSnap("a")).toEqual({
      edges: false,
      windows: false,
      zones: false,
      grid: null,
      threshold: manager.threshold,
      linkedResize: false,
    });
    m.setOptions({ snap: { grid: 40 } });
    m.configure("a", { snap: { zones: false } });
    expect(m.getSnap("a").grid).toBe(40);
  });
});

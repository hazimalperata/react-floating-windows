import { describe, expect, it, vi } from "vitest";
import { parseLayout, parseLayoutEntry } from "../../src/core/layout";
import type { Layout, ManagerOptions, WindowConfig } from "../../src/core/manager-types";
import { createWindowManager } from "../../src/core/store";
import type { Rect, Size } from "../../src/core/types";

const valid = () => ({
  open: true,
  rect: { x: 10, y: 20, width: 300, height: 200 },
  stage: "normal",
  zone: null,
  restoreRect: null,
  prevStage: null,
});

describe("parseLayoutEntry", () => {
  const rejected: [string, unknown][] = [
    ["null", null],
    ["a string", "entry"],
    ["an empty object", {}],
    ["a missing rect", { ...valid(), rect: undefined }],
    ["a rect with NaN", { ...valid(), rect: { ...valid().rect, x: NaN } }],
    ["a rect with undefined", { ...valid(), rect: { ...valid().rect, x: undefined } }],
    ["a negative width", { ...valid(), rect: { ...valid().rect, width: -1 } }],
    ["an infinite width", { ...valid(), rect: { ...valid().rect, width: Infinity } }],
    ["an unknown stage", { ...valid(), stage: "floating" }],
    ["an unknown zone", { ...valid(), zone: "middle" }],
    ["a non-boolean open", { ...valid(), open: "yes" }],
    ["a snapped stage without a zone", { ...valid(), stage: "snapped", zone: null }],
    [
      "a snapped prevStage without a zone",
      { ...valid(), stage: "minimized", prevStage: "snapped", zone: null },
    ],
    ["a minimized prevStage", { ...valid(), prevStage: "minimized" }],
    [
      "a restoreRect with a non-finite field",
      { ...valid(), restoreRect: { x: 0, y: 0, width: 10, height: NaN } },
    ],
  ];

  it.each(rejected)("returns null for %s", (_name, value) => {
    expect(parseLayoutEntry(value)).toBeNull();
  });

  it("returns an independent copy without unknown keys", () => {
    const input = {
      ...valid(),
      stage: "snapped",
      zone: "left",
      restoreRect: { x: 1, y: 2, width: 3, height: 4 },
      prevStage: "normal",
      extra: "dropped",
    };
    const entry = parseLayoutEntry(input);
    expect(entry).toEqual({
      open: true,
      rect: input.rect,
      stage: "snapped",
      zone: "left",
      restoreRect: input.restoreRect,
      prevStage: "normal",
    });
    expect(entry).not.toBe(input);
    expect(entry?.rect).not.toBe(input.rect);
    expect(entry?.restoreRect).not.toBe(input.restoreRect);
  });
});

const B: Size = { width: 800, height: 600 };
const R: Rect = { x: 100, y: 100, width: 300, height: 200 };

function setup(configs: WindowConfig[] = [], options?: ManagerOptions) {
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

const entryAt = (rect: Rect, extra: Record<string, unknown> = {}) => ({
  ...valid(),
  rect,
  ...extra,
});

describe("getLayout", () => {
  it("lists every placed window and survives a JSON round trip", () => {
    const m = setup([at("a"), at("b", { x: 500, y: 100, width: 200, height: 200 })]);
    const layout = m.getLayout();
    expect(layout.version).toBe(1);
    expect(Object.keys(layout.windows).sort()).toEqual(["a", "b"]);
    expect(layout.order).toEqual(["a", "b"]);
    expect(layout.windows.a).toEqual({
      open: true,
      rect: R,
      stage: "normal",
      zone: null,
      restoreRect: null,
      prevStage: null,
    });
    expect(JSON.parse(JSON.stringify(layout))).toEqual(layout);
  });

  it("returns fresh objects every time", () => {
    const m = setup([at("a")]);
    const first = m.getLayout();
    if (first.windows.a !== undefined) first.windows.a.rect.x = 999;
    first.order.push("zzz");
    expect(m.getLayout().windows.a?.rect.x).toBe(100);
    expect(m.getLayout().order).toEqual(["a"]);
    expect(m.getSnapshot().windows.a?.rect.x).toBe(100);
  });

  it("keeps the place of a window that is unmounted at the moment of saving", () => {
    const m = setup([at("a")]);
    const unregister = m.register(at("b", { x: 20, y: 30, width: 200, height: 100 }));
    m.moveTo("b", { x: 40, y: 50 });
    unregister();
    const layout = m.getLayout();
    expect(layout.windows.b).toMatchObject({ rect: { x: 40, y: 50, width: 200, height: 100 } });
    expect(layout.order).toEqual(["a"]);
    expect(JSON.parse(JSON.stringify(layout))).toEqual(layout);
  });

  it("keeps a window that is still waiting for its first measurement", () => {
    const m = createWindowManager();
    m.register(at("a"));
    expect(m.getLayout().windows.a).toMatchObject({ open: true });
    expect(m.getLayout().order).toEqual([]);
  });

  it("carries a custom version", () => {
    const m = setup([at("a")], { layoutVersion: 3 });
    const saved = m.getLayout();
    expect(saved.version).toBe(3);
    expect(parseLayout(saved, 3)).toEqual(saved);
    expect(parseLayout(saved, 1)).toBeNull();
  });

  it("round-trips maximized, snapped and minimized windows into a new manager", () => {
    const configs = [at("a"), at("b"), at("c"), at("d")];
    const first = setup(configs);
    first.maximize("a");
    first.snap("b", "right");
    first.minimize("c");
    first.moveTo("d", { x: 10, y: 20 });
    first.activate("a");
    const layout = first.getLayout();
    const second = setup(configs, { layout });
    expect(second.getLayout()).toEqual(layout);
    expect(second.getSnapshot().order).toEqual(first.getSnapshot().order);
  });

  it("honours the saved order whatever the order of registration", () => {
    const layout: Layout = {
      version: 1,
      windows: {
        a: entryAt(R) as never,
        b: entryAt(R) as never,
        c: entryAt(R) as never,
      },
      order: ["c", "a", "b"],
    };
    const m = setup([at("b"), at("c"), at("a")], { layout });
    expect(m.getSnapshot().order).toEqual(["c", "a", "b"]);
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("keeps listed windows in order around one the layout does not list", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt(R) as never, c: entryAt(R) as never, x: entryAt(R) as never },
      order: ["a", "c"],
    };
    const m = setup([at("c"), at("x"), at("a")], { layout });
    const { order } = m.getSnapshot();
    expect(order.indexOf("a")).toBeLessThan(order.indexOf("c"));
    expect(order).toHaveLength(3);
  });

  it("keeps always-on-top windows above the rest when placing by the layout", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt(R) as never, p: entryAt(R) as never, b: entryAt(R) as never },
      order: ["p", "a", "b"],
    };
    const m = setup([at("p", R, { alwaysOnTop: true }), at("b"), at("a")], { layout });
    expect(m.getSnapshot().order).toEqual(["a", "b", "p"]);
  });

  it("does not raise or focus a window that registers from an entry", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt(R) as never, b: entryAt(R, { open: false }) as never },
      order: ["b", "a"],
    };
    const m = setup([at("a"), at("b", R, { open: true })], { layout });
    expect(m.getSnapshot().order).toEqual(["b", "a"]);
    expect(m.getSnapshot().activeId).toBe("a");
  });

  it("still raises and focuses a window that registers without an entry", () => {
    const layout: Layout = { version: 1, windows: { a: entryAt(R) as never }, order: ["a"] };
    const m = setup([at("a"), at("b")], { layout });
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("ignores a layout order that is not a list, and ids in it that are not strings", () => {
    const m = setup([at("a"), at("b")], {
      layout: { version: 1, windows: { a: entryAt(R) as never }, order: 5 as never },
    });
    expect(m.getSnapshot().order).toEqual(["a", "b"]);
    const second = setup([at("a"), at("b")], {
      layout: { version: 1, windows: {}, order: [7, null, "b", "a"] as never },
    });
    expect(second.getSnapshot().order).toEqual(["a", "b"]);
  });
});

describe("setLayout", () => {
  it("applies entries, orders the windows and activates the topmost open one", () => {
    const m = setup([at("a"), at("b"), at("c"), at("d", R, { open: false })]);
    const layout: Layout = {
      version: 1,
      windows: {
        a: entryAt({ x: 10, y: 20, width: 200, height: 100 }, { open: true }) as never,
        b: entryAt({ x: 30, y: 40, width: 200, height: 100 }, { open: false }) as never,
        z: entryAt(R) as never,
      },
      order: ["b", "a", "z"],
    };
    const states = vi.fn();
    const rects = vi.fn();
    m.subscribe(states);
    m.subscribeRect("a", rects);
    m.setLayout(layout);
    expect(states).toHaveBeenCalledTimes(1);
    expect(rects).toHaveBeenCalledTimes(1);
    const snapshot = m.getSnapshot();
    expect(snapshot.windows.a?.rect).toEqual({ x: 10, y: 20, width: 200, height: 100 });
    expect(snapshot.windows.b).toMatchObject({ open: false, rect: { x: 30, y: 40 } });
    expect(m.getRect("a")).toEqual({ x: 10, y: 20, width: 200, height: 100 });
    // c and d are not in the layout: they stay on top, in their old order.
    expect(snapshot.order).toEqual(["b", "a", "c", "d"]);
    expect(snapshot.activeId).toBe("c");
  });

  it("applies stages, zones and restore rectangles", () => {
    const m = setup([at("a")]);
    m.setLayout({
      version: 1,
      windows: {
        a: entryAt(
          { x: 0, y: 0, width: 400, height: 600 },
          { stage: "snapped", zone: "left", restoreRect: R },
        ) as never,
      },
      order: ["a"],
    });
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "snapped",
      zone: "left",
      restoreRect: R,
      rect: { x: 0, y: 0, width: 400, height: 600 },
    });
  });

  it("keeps entries of unregistered ids and applies them when the id registers", () => {
    const m = setup([at("a")]);
    m.setLayout({
      version: 1,
      windows: { z: entryAt({ x: 60, y: 70, width: 200, height: 100 }) as never },
      order: [],
    });
    expect(m.getLayout().windows.z).toMatchObject({ rect: { x: 60, y: 70 } });
    m.register({ id: "z", size: { width: 50, height: 50 } });
    expect(m.getSnapshot().windows.z).toMatchObject({
      open: true,
      rect: { x: 60, y: 70, width: 200, height: 100 },
    });
  });

  it("replaces a pending entry and leaves other pending ids alone", () => {
    const m = setup([], {
      layout: {
        version: 1,
        windows: { y: entryAt(R) as never, z: entryAt(R) as never },
        order: [],
      },
    });
    m.setLayout({
      version: 1,
      windows: { z: entryAt({ x: 5, y: 5, width: 200, height: 100 }) as never },
      order: [],
    });
    m.register({ id: "z", size: { width: 50, height: 50 } });
    m.register({ id: "y", size: { width: 50, height: 50 } });
    expect(m.getSnapshot().windows.z?.rect).toMatchObject({ x: 5, y: 5 });
    expect(m.getSnapshot().windows.y?.rect).toMatchObject({ x: 100, y: 100 });
  });

  it("clamps a rectangle outside the surface instead of applying it", () => {
    const m = setup([at("a")]);
    m.setLayout({
      version: 1,
      windows: { a: entryAt({ x: 5000, y: 5000, width: 300, height: 200 }) as never },
      order: ["a"],
    });
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 500, y: 400, width: 300, height: 200 });
    expect(m.getRect("a")).toEqual({ x: 500, y: 400, width: 300, height: 200 });
  });

  it("ignores an invalid layout without a notification", () => {
    const m = setup([at("a")]);
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    const broken: unknown[] = [
      null,
      "x",
      { version: 2, windows: {}, order: [] },
      { version: 1, windows: { a: { ...valid(), stage: "floating" } }, order: [] },
      { version: 1, windows: { a: valid() }, order: [1] },
    ];
    for (const layout of broken) m.setLayout(layout as never);
    expect(m.getSnapshot()).toBe(before);
    expect(states).not.toHaveBeenCalled();
  });

  it("places a window that is not measured yet from the entry at its first measurement", () => {
    const m = createWindowManager();
    m.register(at("a"));
    m.setLayout({
      version: 1,
      windows: { a: entryAt({ x: 60, y: 70, width: 200, height: 100 }) as never },
      order: ["a"],
    });
    m.setBounds(B);
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 60, y: 70, width: 200, height: 100 });
  });
});

describe("parseLayout", () => {
  const good = (): Layout => ({
    version: 1,
    windows: { a: entryAt(R) as never },
    order: ["a"],
  });

  const rejected: [string, unknown][] = [
    ["null", null],
    ["a string", "layout"],
    ["an empty object", {}],
    ["a wrong version", { ...good(), version: 2 }],
    ["windows that is an array", { ...good(), windows: [] }],
    ["windows that is missing", { version: 1, order: [] }],
    ["an order that is missing", { version: 1, windows: {} }],
    ["an entry without a rect", { ...good(), windows: { a: { ...valid(), rect: undefined } } }],
    [
      "an entry with a non-finite rect field",
      { ...good(), windows: { a: entryAt({ ...R, x: Infinity }) } },
    ],
    ["an entry with an unknown stage", { ...good(), windows: { a: entryAt(R, { stage: "x" }) } }],
    ["an entry with an unknown zone", { ...good(), windows: { a: entryAt(R, { zone: "x" }) } }],
    ["an order with a non-string", { ...good(), order: ["a", 5] }],
  ];

  it.each(rejected)("returns null for %s", (_name, value) => {
    expect(parseLayout(value, 1)).toBeNull();
  });

  it("accepts a valid layout as an independent copy without unknown keys", () => {
    const input = { ...good(), extra: 1, windows: { a: { ...entryAt(R), more: true } } };
    const parsed = parseLayout(input, 1);
    expect(parsed).toEqual(good());
    expect(parsed?.windows.a).not.toBe(input.windows.a);
    expect(parsed?.windows.a?.rect).not.toBe(input.windows.a.rect);
  });

  it("drops ids from the order that have no entry, and repeats", () => {
    const parsed = parseLayout({ ...good(), order: ["x", "a", "a"] }, 1);
    expect(parsed?.order).toEqual(["a"]);
  });

  it("keeps an id such as __proto__ as plain data", () => {
    const input = JSON.parse(
      `{"version":1,"windows":{"__proto__":${JSON.stringify(valid())}},"order":[]}`,
    ) as unknown;
    const parsed = parseLayout(input, 1);
    expect(Object.keys(parsed?.windows ?? {})).toEqual(["__proto__"]);
    expect(Object.getPrototypeOf(parsed?.windows)).toBe(Object.prototype);
  });
});

import { describe, expect, it, vi } from "vitest";
import { parseLayout, parseLayoutEntry } from "../../src/core/layout";
import type {
  Layout,
  LayoutEntry,
  WindowManagerOptions,
  WindowConfig,
} from "../../src/core/manager-types";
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
      prevStage: null,
      extra: "dropped",
    };
    const entry = parseLayoutEntry(input);
    expect(entry).toEqual({
      open: true,
      rect: input.rect,
      stage: "snapped",
      zone: "left",
      restoreRect: input.restoreRect,
      prevStage: null,
    });
    expect(entry).not.toBe(input);
    expect(entry?.rect).not.toBe(input.rect);
    expect(entry?.restoreRect).not.toBe(input.restoreRect);
  });
});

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

function entryOf(layout: Layout, id: string): LayoutEntry {
  const entry = layout.windows[id];
  if (entry === undefined) throw new Error(`The layout has no entry for "${id}".`);
  return entry;
}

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
    expect(layout.order).toEqual(["a", "b"]);
    expect(JSON.parse(JSON.stringify(layout))).toEqual(layout);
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
      activeId: null,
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
      activeId: null,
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
      activeId: null,
    };
    const m = setup([at("p", R, { alwaysOnTop: true }), at("b"), at("a")], { layout });
    expect(m.getSnapshot().order).toEqual(["a", "b", "p"]);
  });

  it("does not raise or focus a window that registers from an entry", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt(R) as never, b: entryAt(R, { open: false }) as never },
      order: ["b", "a"],
      activeId: null,
    };
    const m = setup([at("a"), at("b", R, { open: true })], { layout });
    expect(m.getSnapshot().order).toEqual(["b", "a"]);
    expect(m.getSnapshot().activeId).toBe("a");
  });

  it("still raises and focuses a window that registers without an entry", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt(R) as never },
      order: ["a"],
      activeId: null,
    };
    const m = setup([at("a"), at("b")], { layout });
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("ignores a layout order that is not a list, and ids in it that are not strings", () => {
    const m = setup([at("a"), at("b")], {
      layout: {
        version: 1,
        windows: { a: entryAt(R) as never },
        order: 5 as never,
        activeId: null,
      },
    });
    expect(m.getSnapshot().order).toEqual(["a", "b"]);
    const second = setup([at("a"), at("b")], {
      layout: { version: 1, windows: {}, order: [7, null, "b", "a"] as never, activeId: null },
    });
    expect(second.getSnapshot().order).toEqual(["a", "b"]);
  });
});

describe("setLayout", () => {
  it("applies entries, orders the windows and keeps the active one when none is named", () => {
    const m = setup([at("a"), at("b"), at("c"), at("d", R, { open: false })]);
    const layout: Layout = {
      version: 1,
      windows: {
        a: entryAt({ x: 10, y: 20, width: 200, height: 100 }, { open: true }) as never,
        b: entryAt({ x: 30, y: 40, width: 200, height: 100 }, { open: false }) as never,
        z: entryAt(R) as never,
      },
      order: ["b", "a", "z"],
      activeId: null,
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
      activeId: null,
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
      activeId: null,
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
        activeId: null,
      },
    });
    m.setLayout({
      version: 1,
      windows: { z: entryAt({ x: 5, y: 5, width: 200, height: 100 }) as never },
      order: [],
      activeId: null,
    });
    m.register({ id: "z", size: { width: 50, height: 50 } });
    m.register({ id: "y", size: { width: 50, height: 50 } });
    expect(m.getSnapshot().windows.z?.rect).toMatchObject({ x: 5, y: 5 });
    expect(m.getSnapshot().windows.y?.rect).toMatchObject({ x: 100, y: 100 });
  });

  it("clamps a rectangle outside the surface instead of applying it", () => {
    const m = setup([at("a")], { keepInBounds: "full" });
    m.setLayout({
      version: 1,
      windows: { a: entryAt({ x: 5000, y: 5000, width: 300, height: 200 }) as never },
      order: ["a"],
      activeId: null,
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
      activeId: null,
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
    activeId: null,
    zoneSplit: { x: 0.5, yLeft: 0.5, yRight: 0.5 },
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

describe("the active window in a layout", () => {
  const three = () => setup([at("a"), at("b"), at("p", R, { alwaysOnTop: true })]);

  it("saves the active window", () => {
    const m = three();
    m.activate("a");
    expect(m.getLayout().activeId).toBe("a");
    expect(parseLayout(m.getLayout(), 1)?.activeId).toBe("a");
  });

  it("saves null when the active window has no entry to save", () => {
    const m = createWindowManager();
    m.register(at("a"));
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getLayout().activeId).toBeNull();
  });

  it("parses a layout without activeId as null, and rejects one that is not a string", () => {
    const base = { version: 1, windows: { a: entryAt(R) }, order: ["a"] };
    expect(parseLayout(base, 1)?.activeId).toBeNull();
    expect(parseLayout({ ...base, activeId: null }, 1)?.activeId).toBeNull();
    expect(parseLayout({ ...base, activeId: "a" }, 1)?.activeId).toBe("a");
    expect(parseLayout({ ...base, activeId: "zzz" }, 1)?.activeId).toBeNull();
    expect(parseLayout({ ...base, activeId: 5 }, 1)).toBeNull();
    expect(parseLayout({ ...base, activeId: {} }, 1)).toBeNull();
  });

  it("changes nothing when the layout just saved is applied, with a window on top", () => {
    const m = three();
    m.activate("a");
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    m.setLayout(m.getLayout());
    expect(m.getSnapshot()).toBe(before);
    expect(m.getSnapshot().activeId).toBe("a");
    expect(states).not.toHaveBeenCalled();
  });

  it("changes nothing for a plain pair either", () => {
    const m = setup([at("a"), at("b")]);
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    m.setLayout(m.getLayout());
    expect(m.getSnapshot()).toBe(before);
    expect(states).not.toHaveBeenCalled();
  });

  it("activates the layout's active window without raising it", () => {
    const m = three();
    const saved = m.getLayout();
    m.activate("b");
    m.setLayout({ ...saved, activeId: "a", order: ["a", "b", "p"] });
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getSnapshot().order).toEqual(["a", "b", "p"]);
  });

  it("keeps the current active window when the layout's one cannot be active", () => {
    const m = three();
    m.activate("b");
    const saved = m.getLayout();
    m.setLayout({
      ...saved,
      windows: { ...saved.windows, a: { ...entryOf(saved, "a"), open: false } },
      activeId: "a",
    });
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("hands focus to the topmost open window when the active one is closed by the layout", () => {
    const m = three();
    m.activate("b");
    const saved = m.getLayout();
    m.setLayout({
      ...saved,
      windows: { ...saved.windows, b: { ...entryOf(saved, "b"), open: false } },
      activeId: null,
    });
    expect(m.getSnapshot().activeId).toBe("p");
  });

  it("gives focus to the layout option's active window once, when it registers", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt(R) as never, b: entryAt(R) as never, c: entryAt(R) as never },
      order: ["a", "b", "c"],
      activeId: "a",
    };
    const m = setup([at("c"), at("b")], { layout });
    // Windows that register from an entry do not take focus; the topmost one holds it meanwhile.
    expect(m.getSnapshot().activeId).toBe("c");
    const unregister = m.register(at("a"));
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getSnapshot().order).toEqual(["a", "b", "c"]);
    unregister();
    m.activate("b");
    m.register(at("a"));
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("does not move focus when a window remounts from its remembered entry", () => {
    const m = createWindowManager();
    m.setBounds(B);
    m.register(at("a"));
    const unregisterB = m.register(at("b"));
    m.register(at("p", R, { alwaysOnTop: true }));
    m.activate("a");
    unregisterB();
    m.register(at("b"));
    expect(m.getSnapshot().activeId).toBe("a");
  });

  it("round-trips the active window into a new manager", () => {
    const configs = [at("a"), at("b"), at("p", R, { alwaysOnTop: true })];
    const first = setup(configs);
    first.activate("a");
    const layout = first.getLayout();
    const second = setup(configs, { layout });
    expect(second.getSnapshot().activeId).toBe("a");
    expect(second.getLayout()).toEqual(layout);
  });

  it("lets a remounting window take focus only when the active one cannot keep it", () => {
    const m = createWindowManager();
    m.setBounds(B);
    m.register(at("a"));
    const unregisterB = m.register(at("b"));
    unregisterB();
    m.close("a");
    m.register(at("b"));
    expect(m.getSnapshot().activeId).toBe("b");
  });
});

describe("entries whose stage fields disagree", () => {
  const rejectedOnes: [string, Record<string, unknown>][] = [
    ["snapped without a zone", { stage: "snapped", zone: null }],
    ["minimized from snapped without a zone", { stage: "minimized", prevStage: "snapped" }],
  ];

  it.each(rejectedOnes)("still rejects %s", (_name, fields) => {
    expect(parseLayoutEntry({ ...valid(), ...fields })).toBeNull();
  });

  const normalized: [string, Record<string, unknown>, Record<string, unknown>][] = [
    [
      "a normal entry drops its zone, restore rectangle and previous stage",
      { stage: "normal", zone: "left", restoreRect: R, prevStage: "maximized" },
      { stage: "normal", zone: null, restoreRect: null, prevStage: null },
    ],
    [
      "a maximized entry drops its zone and previous stage",
      { stage: "maximized", zone: "left", restoreRect: R, prevStage: "snapped" },
      { stage: "maximized", zone: null, restoreRect: R, prevStage: null },
    ],
    [
      "a snapped entry drops its previous stage",
      { stage: "snapped", zone: "left", restoreRect: R, prevStage: "maximized" },
      { stage: "snapped", zone: "left", restoreRect: R, prevStage: null },
    ],
    [
      "a minimized entry without a previous stage comes back as normal",
      { stage: "minimized", zone: "left", restoreRect: R, prevStage: null },
      { stage: "minimized", zone: null, restoreRect: null, prevStage: "normal" },
    ],
    [
      "a minimized entry from maximized drops its zone",
      { stage: "minimized", zone: "right", restoreRect: R, prevStage: "maximized" },
      { stage: "minimized", zone: null, restoreRect: R, prevStage: "maximized" },
    ],
  ];

  it.each(normalized)("%s", (_name, fields, expected) => {
    expect(parseLayoutEntry({ ...valid(), ...fields })).toMatchObject(expected);
  });

  it("applies a contradictory entry as a consistent window", () => {
    const m = setup([at("a")]);
    m.setLayout({
      version: 1,
      windows: {
        a: entryAt(R, {
          zone: "left",
          restoreRect: { x: 600, y: 500, width: 150, height: 90 },
          prevStage: "maximized",
        }) as never,
      },
      order: ["a"],
      activeId: null,
    });
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "normal",
      zone: null,
      restoreRect: null,
      prevStage: null,
    });
    m.maximize("a");
    m.restore("a");
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
  });

  it("restores a maximized entry without a restore rectangle to the rectangle it has", () => {
    const m = setup([at("a")]);
    m.setLayout({
      version: 1,
      windows: {
        // Smaller than the surface: the stage fills it, and the entry's own rectangle is what comes back.
        a: entryAt(R, { stage: "maximized", restoreRect: null }) as never,
      },
      order: ["a"],
      activeId: null,
    });
    m.restore("a");
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "normal",
      restoreRect: null,
      rect: R,
    });
  });
});

describe("large layouts", () => {
  it("parses 20,000 entries in linear time", () => {
    const windows: Record<string, unknown> = {};
    const order: string[] = [];
    for (let i = 0; i < 20_000; i++) {
      windows[`w${i}`] = valid();
      order.push(`w${i}`, `w${i}`);
    }
    const started = performance.now();
    const parsed = parseLayout({ version: 1, windows, order }, 1);
    // The quadratic version took over a second on a fast machine; linear takes a few ms.
    expect(performance.now() - started).toBeLessThan(400);
    expect(parsed?.order).toHaveLength(20_000);
  });
});

describe("the stacking order of remembered windows", () => {
  const three = () => setup([at("a"), at("b"), at("c")]);

  it("saves an unmounted window at its place in the stack", () => {
    const m = three();
    m.register(at("d"))();
    expect(m.getLayout().order).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps a remembered window between the windows it was between", () => {
    const m = createWindowManager();
    m.setBounds(B);
    m.register(at("a"));
    const unregisterB = m.register(at("b"));
    m.register(at("c"));
    unregisterB();
    expect(m.getLayout().order).toEqual(["a", "b", "c"]);
    m.register(at("b"));
    expect(m.getSnapshot().order).toEqual(["a", "b", "c"]);
  });

  it("brings the remembered place into a new manager", () => {
    const first = createWindowManager();
    first.setBounds(B);
    first.register(at("a"));
    const unregisterB = first.register(at("b"));
    first.register(at("c"));
    unregisterB();
    const second = setup([at("c"), at("a")], { layout: first.getLayout() });
    expect(second.getLayout().order).toEqual(["a", "b", "c"]);
    second.register(at("b"));
    expect(second.getSnapshot().order).toEqual(["a", "b", "c"]);
  });

  it("lists ids of a layout option that never registered at their place", () => {
    const layout: Layout = {
      version: 1,
      windows: { x: entryAt(R) as never, a: entryAt(R) as never, y: entryAt(R) as never },
      order: ["x", "a", "y"],
      activeId: null,
    };
    const m = setup([at("a")], { layout });
    expect(m.getLayout().order).toEqual(["x", "a", "y"]);
  });

  it("keeps the order a permutation when remembered windows outlive their neighbours", () => {
    const m = createWindowManager();
    m.setBounds(B);
    const unregisters = ["a", "b", "c", "d"].map((id) => m.register(at(id)));
    for (const unregister of unregisters) unregister();
    expect(m.getLayout().order).toEqual(["a", "b", "c", "d"]);
    m.register(at("c"));
    m.register(at("a"));
    expect(m.getSnapshot().order).toEqual(["a", "c"]);
    expect(m.getLayout().order).toEqual(["a", "b", "c", "d"]);
  });
});

describe("windows that are not placed yet", () => {
  it("leaves out a window that has never had a rectangle", () => {
    const m = createWindowManager();
    m.register(at("a"));
    expect(m.getLayout().windows.a).toBeUndefined();
    expect(m.getLayout().order).toEqual([]);
  });

  it("keeps the entry of a window that registered from one, outside the order", () => {
    const layout: Layout = {
      version: 1,
      windows: { a: entryAt({ x: 60, y: 70, width: 200, height: 100 }) as never },
      order: ["a"],
      activeId: null,
    };
    const m = createWindowManager({ layout });
    m.register(at("a"));
    expect(m.getLayout().windows.a).toMatchObject({ rect: { x: 60, y: 70, width: 200 } });
    expect(m.getLayout().order).toEqual([]);
  });
});

describe("forgetting a window", () => {
  it("drops the remembered entry and place of an unregistered id, telling listeners once", () => {
    const m = setup([at("a")]);
    const unregister = m.register(at("b", { x: 20, y: 30, width: 200, height: 100 }));
    m.moveTo("b", { x: 40, y: 50 });
    unregister();
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    m.forget("b");
    expect(m.getSnapshot()).toBe(before);
    expect(states).toHaveBeenCalledTimes(1);
    m.forget("b");
    expect(states).toHaveBeenCalledTimes(1);
    expect(m.getLayout().windows.b).toBeUndefined();
    expect(m.getLayout().order).toEqual(["a"]);
    // Without an entry the window starts over from its config and takes focus as a new one.
    m.register(at("b", { x: 20, y: 30, width: 200, height: 100 }));
    expect(m.getSnapshot().windows.b?.rect).toMatchObject({ x: 20, y: 30 });
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("does nothing, and notifies nobody, for a registered or unknown id", () => {
    const m = setup([at("a")]);
    const layout = m.getLayout();
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    m.forget("a");
    m.forget("nobody");
    expect(m.getLayout()).toEqual(layout);
    expect(m.getSnapshot()).toBe(before);
    expect(states).not.toHaveBeenCalled();
  });

  it("notifies for a remembered place or a wanted focus alone, and survives a throwing listener", () => {
    const m = setup([]);
    m.setLayout({
      version: 1,
      windows: {
        x: {
          open: true,
          rect: { x: 1, y: 2, width: 200, height: 100 },
          stage: "normal",
          zone: null,
          restoreRect: null,
          prevStage: null,
        },
      },
      order: ["x"],
      activeId: "x",
    });
    const states = vi.fn(() => {
      throw new Error("faulty listener");
    });
    m.subscribe(states);
    // The error is reported out of band; it must not reach the caller of `forget`.
    const queued: (() => void)[] = [];
    const spy = vi.spyOn(globalThis, "queueMicrotask").mockImplementation((callback) => {
      queued.push(callback);
    });
    expect(() => m.forget("x")).not.toThrow();
    expect(states).toHaveBeenCalledTimes(1);
    expect(m.getLayout().windows.x).toBeUndefined();
    expect(queued).toHaveLength(1);
    expect(() => queued[0]?.()).toThrow("faulty listener");
    spy.mockRestore();
  });

  it("forgets on unregister when told to", () => {
    const m = setup([at("a")]);
    const unregister = m.register(at("b"));
    m.moveTo("b", { x: 0, y: 0 });
    unregister({ forget: true });
    expect(m.getSnapshot().windows.b).toBeUndefined();
    expect(m.getLayout().windows.b).toBeUndefined();
    expect(m.getLayout().order).toEqual(["a"]);
    m.register(at("b"));
    expect(m.getSnapshot().windows.b?.rect).toEqual(R);
  });

  it("keeps a saved layout small when ids come from data", () => {
    const m = setup([]);
    for (let i = 0; i < 1000; i++) m.register(at(`doc-${i}`))({ forget: true });
    expect(Object.keys(m.getLayout().windows)).toHaveLength(0);
    expect(m.getLayout().order).toHaveLength(0);
  });
});

describe("the lines between the snap zones in a layout", () => {
  const W: Size = { width: 1000, height: 600 };
  const MIDDLE = { x: 0.5, yLeft: 0.5, yRight: 0.5 };
  const empty = { version: 1, windows: {}, order: [], activeId: null };

  function wide(configs: WindowConfig[] = [], options?: WindowManagerOptions) {
    const manager = createWindowManager(options);
    manager.setBounds(W);
    for (const config of configs) manager.register(config);
    return manager;
  }

  it("reads a layout without zoneSplit as one with the lines at the middle", () => {
    const parsed = parseLayout(empty, 1);
    expect(parsed).toEqual({ ...empty, zoneSplit: MIDDLE });
    expect(Object.keys(parsed ?? {})).toEqual([
      "version",
      "windows",
      "order",
      "activeId",
      "zoneSplit",
    ]);
  });

  it("keeps only the three lines, in a fixed order", () => {
    const parsed = parseLayout(
      { ...empty, zoneSplit: { yRight: 0.7, x: 0.6, yLeft: 0.25, extra: 1 } },
      1,
    );
    expect(parsed?.zoneSplit).toEqual({ x: 0.6, yLeft: 0.25, yRight: 0.7 });
    expect(Object.keys(parsed?.zoneSplit ?? {})).toEqual(["x", "yLeft", "yRight"]);
  });

  it.each([
    ["null", null],
    ["a string", "half"],
    ["a line at 0", { x: 0, yLeft: 0.5, yRight: 0.5 }],
    ["a line at 1", { x: 1, yLeft: 0.5, yRight: 0.5 }],
    ["a line that is NaN", { x: NaN, yLeft: 0.5, yRight: 0.5 }],
    ["a missing line", { x: 0.5, yLeft: 0.5 }],
  ])("rejects a zoneSplit of %s", (_name, zoneSplit) => {
    expect(parseLayout({ ...empty, zoneSplit }, 1)).toBeNull();
  });

  it("round-trips as the same JSON text, with zoneSplit last", () => {
    const m = wide([at("a")]);
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    const layout = m.getLayout();
    expect(Object.keys(layout).at(-1)).toBe("zoneSplit");
    expect(layout.zoneSplit).toEqual({ x: 0.6, yLeft: 0.5, yRight: 0.5 });
    expect(JSON.stringify(parseLayout(layout, 1))).toBe(JSON.stringify(layout));
    const listener = vi.fn();
    m.subscribe(listener);
    m.setLayout(layout);
    expect(listener).not.toHaveBeenCalled();
  });

  it("moves the lines for a layout that changes them, closed windows included", () => {
    const m = wide([at("a"), at("b", R)]);
    m.snap("a", "left");
    m.snap("b", "right");
    m.close("b");
    const layout = m.getLayout();
    const listener = vi.fn();
    m.subscribe(listener);
    m.setLayout({ ...layout, zoneSplit: { ...MIDDLE, x: 0.7 } });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 700, height: 600 });
    m.open("b");
    expect(m.getSnapshot().windows.b?.rect).toEqual({ x: 700, y: 0, width: 300, height: 600 });

    const without: Partial<Layout> = m.getLayout();
    delete without.zoneSplit;
    m.setLayout(without as Layout);
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
  });

  describe("as the layout option", () => {
    const snapped = (zoneSplit: unknown) => ({
      version: 1,
      windows: {
        a: entryAt({ x: 0, y: 0, width: 500, height: 600 }, { stage: "snapped", zone: "left" }),
      },
      order: ["a"],
      activeId: null,
      zoneSplit,
    });

    it("fits a snapped window to the saved lines", () => {
      const m = createWindowManager({
        layout: snapped({ x: 0.6, yLeft: 0.5, yRight: 0.5 }) as never,
      });
      m.setBounds(W);
      m.register({ id: "a" });
      expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 600, height: 600 });
    });

    it("keeps the entries and the default lines when the lines do not read", () => {
      const m = createWindowManager({ layout: snapped({ x: 2 }) as never });
      m.setBounds(W);
      m.register({ id: "a" });
      expect(m.getSnapshot().zoneSplit).toEqual(MIDDLE);
      expect(m.getSnapshot().windows.a).toMatchObject({ stage: "snapped", zone: "left" });
    });
  });
});

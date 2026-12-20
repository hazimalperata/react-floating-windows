import { describe, expect, it, vi } from "vitest";
import { createWindowManager } from "../../src/core/store";
import type { WindowConfig, WindowManagerOptions } from "../../src/core/manager-types";
import type { Point, Rect, ResizeDirection, Size } from "../../src/core/types";

const B: Size = { width: 1000, height: 600 };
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

type Store = ReturnType<typeof setup>;
const r = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
const snapshotRect = (m: Store, id: string) => m.getSnapshot().windows[id]?.rect;
const MIDDLE: Point = { x: 500, y: 300 };

/** Two halves, `a` on the left and `b` on the right. */
function halves(options?: WindowManagerOptions, bExtra: Partial<WindowConfig> = {}) {
  const m = setup([at("a"), at("b", bExtra)], options);
  m.snap("a", "left");
  m.snap("b", "right");
  return m;
}

/** The four quarters, `a` to `d` clockwise from the top left. */
function quarters() {
  const m = setup([at("a"), at("b"), at("c"), at("d")]);
  m.snap("a", "top-left");
  m.snap("b", "top-right");
  m.snap("c", "bottom-left");
  m.snap("d", "bottom-right");
  return m;
}

const begin = (m: Store, id: string, direction: ResizeDirection, from: Point = MIDDLE) => {
  const g = m.beginGesture(id, { resize: direction }, from);
  if (g === null) throw new Error("the gesture did not start");
  return g;
};

describe("a linked resize", () => {
  it("moves the line and both halves on the live rectangles, and commits once", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    const listener = vi.fn();
    m.subscribe(listener);
    g.update({ x: 600, y: 300 });
    expect(m.getRect("a")).toEqual(r(0, 0, 600, 600));
    expect(m.getRect("b")).toEqual(r(600, 0, 400, 600));
    expect(listener).not.toHaveBeenCalled();
    expect(snapshotRect(m, "b")).toEqual(r(500, 0, 500, 600));
    g.commit();
    const s = m.getSnapshot();
    expect(s.windows.a).toMatchObject({ stage: "snapped", zone: "left", rect: r(0, 0, 600, 600) });
    expect(s.windows.b).toMatchObject({
      stage: "snapped",
      zone: "right",
      rect: r(600, 0, 400, 600),
    });
    expect(s.zoneSplit.x).toBe(0.6);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("sticks to exactly the middle when it comes back", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    g.update({ x: 505, y: 300 });
    g.commit();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
  });

  it("moves the quarters of the other side with a half", () => {
    const m = setup([at("a"), at("b"), at("c")]);
    m.snap("a", "left");
    m.snap("b", "top-right");
    m.snap("c", "bottom-right");
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    expect(m.getRect("b")).toEqual(r(600, 0, 400, 300));
    expect(m.getRect("c")).toEqual(r(600, 300, 400, 300));
    g.commit();
    expect(snapshotRect(m, "b")).toEqual(r(600, 0, 400, 300));
    expect(snapshotRect(m, "c")).toEqual(r(600, 300, 400, 300));
  });

  it("moves both lines of the inner corner", () => {
    const m = quarters();
    const g = begin(m, "a", "bottom-right");
    g.update({ x: 600, y: 360 });
    expect(m.getRect("a")).toEqual(r(0, 0, 600, 360));
    expect(m.getRect("c")).toEqual(r(0, 360, 600, 240));
    expect(m.getRect("b")).toEqual(r(600, 0, 400, 300));
    expect(m.getRect("d")).toEqual(r(600, 300, 400, 300));
    g.commit();
    expect(m.getSnapshot().zoneSplit).toEqual({ x: 0.6, yLeft: 0.6, yRight: 0.5 });
  });

  it.each<ResizeDirection>(["left", "top"])(
    "frees the window at the %s edge, as before",
    (direction) => {
      const m = halves();
      const from = direction === "left" ? { x: 0, y: 300 } : { x: 250, y: 0 };
      const g = begin(m, "a", direction, from);
      g.update({ x: from.x + 40, y: from.y + 40 });
      const a = m.getSnapshot().windows.a;
      expect(a).toMatchObject({ stage: "normal", zone: null });
      expect(m.getRect("a")?.width).toBe(direction === "left" ? 460 : 500);
      expect(snapshotRect(m, "b")).toEqual(r(500, 0, 500, 600));
    },
  );

  it("stops at the limits of the neighbour, and a line past its range only moves towards it", () => {
    const m = halves(undefined, { maxSize: { width: 450, height: 10000 } });
    const g = begin(m, "a", "right");
    g.update({ x: 400, y: 300 });
    expect(m.getRect("a")).toEqual(r(0, 0, 500, 600));
    g.update({ x: 600, y: 300 });
    g.commit();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.6);
  });

  it("restores every window on cancel, with one notification", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    const listener = vi.fn();
    m.subscribe(listener);
    g.cancel();
    expect(m.getRect("a")).toEqual(r(0, 0, 500, 600));
    expect(m.getRect("b")).toEqual(r(500, 0, 500, 600));
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("the options of a linked resize", () => {
  const dragRight = (m: Store) => {
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    return g;
  };

  it("is off for the manager", () => {
    const m = halves({ snap: { linkedResize: false } });
    dragRight(m);
    expect(m.getSnapshot().windows.a).toMatchObject({ stage: "normal", zone: null });
    expect(snapshotRect(m, "b")).toEqual(r(500, 0, 500, 600));
  });

  it("is off for a window that says so, or that turns snapping off", () => {
    for (const snap of [{ linkedResize: false }, false] as const) {
      const m = halves();
      m.configure("a", { snap });
      dragRight(m);
      expect(m.getSnapshot().windows.a?.stage).toBe("normal");
      expect(snapshotRect(m, "b")).toEqual(r(500, 0, 500, 600));
      expect(m.getRect("b")).toEqual(r(500, 0, 500, 600));
    }
  });

  it("is on for a window that says so when the manager has it off", () => {
    const m = halves({ snap: { linkedResize: false } });
    m.configure("a", { snap: { linkedResize: true } });
    dragRight(m);
    expect(m.getSnapshot().windows.a?.stage).toBe("snapped");
    expect(m.getRect("b")).toEqual(r(600, 0, 400, 600));
  });

  it("does not keep a neighbour that turned snapping off from following", () => {
    const m = halves();
    m.configure("b", { snap: false });
    dragRight(m);
    expect(m.getRect("b")).toEqual(r(600, 0, 400, 600));
  });
});

describe("a line at a whole pixel", () => {
  it("ends exactly where the pointer put it, though 460 / 800 times 800 is a hair under 460", () => {
    const m = halves();
    m.setBounds({ width: 800, height: 600 });
    const g = begin(m, "a", "right", { x: 400, y: 300 });
    g.update({ x: 460, y: 300 });
    g.commit();
    expect(snapshotRect(m, "a")).toEqual(r(0, 0, 460, 600));
    expect(snapshotRect(m, "b")).toEqual(r(460, 0, 340, 600));
  });
});

describe("actions during a linked resize", () => {
  it("keeps the live rectangles when a neighbour closes, and the commit leaves the line", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    m.close("b");
    expect(m.getRect("a")).toEqual(r(0, 0, 600, 600));
    expect(m.getRect("b")).toEqual(snapshotRect(m, "b"));
    g.commit();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.6);
    m.open("b");
    expect(snapshotRect(m, "b")).toEqual(r(600, 0, 400, 600));
  });

  it("draws no follower that a listener closed in the middle of a frame", () => {
    const m = quarters();
    // b is drawn before c; its listener closes c, which ends the walk over the old followers.
    m.subscribeRect("b", () => {
      if (m.getSnapshot().windows.c?.open) m.close("c");
    });
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    expect(m.getSnapshot().windows.c?.open).toBe(false);
    expect(m.getRect("c")).toEqual(snapshotRect(m, "c"));
    g.cancel();
  });

  it("ends the gesture when a line is set by hand, with every window where the snapshot has it", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    m.setZoneSplit({ x: 0.3 });
    expect(m.getSnapshot().gesture).toBeNull();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.3);
    for (const id of ["a", "b"]) expect(m.getRect(id)).toEqual(snapshotRect(m, id));
    expect(snapshotRect(m, "a")).toEqual(r(0, 0, 300, 600));
    expect(snapshotRect(m, "b")).toEqual(r(300, 0, 700, 600));
    g.update({ x: 700, y: 300 });
    expect(m.getSnapshot().zoneSplit.x).toBe(0.3);
  });

  it("holds the line at a neighbour's new minimum at once", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    m.configure("b", { minSize: { width: 450, height: 80 } });
    expect(m.getRect("a")).toEqual(r(0, 0, 550, 600));
    expect(m.getRect("b")).toEqual(r(550, 0, 450, 600));
    g.commit();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.55);
  });

  it("follows the pointer under the new bounds", () => {
    const m = halves();
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    m.setBounds({ width: 800, height: 600 });
    expect(m.getRect("a")).toEqual(r(0, 0, 500, 600));
    expect(m.getRect("b")).toEqual(r(500, 0, 300, 600));
    g.commit();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.625);
    expect(snapshotRect(m, "a")).toEqual(r(0, 0, 500, 600));
    expect(snapshotRect(m, "b")).toEqual(r(500, 0, 300, 600));
  });

  it("keeps a line that another action reset when the drag commits", () => {
    const m = setup([at("a"), at("b"), at("c"), at("d")]);
    m.snap("a", "left");
    m.snap("d", "bottom-right");
    m.setZoneSplit({ yRight: 0.7 });
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    m.restore("d");
    m.snap("c", "top-right");
    g.commit();
    expect(m.getSnapshot().zoneSplit).toEqual({ x: 0.6, yLeft: 0.5, yRight: 0.5 });
    expect(snapshotRect(m, "c")).toEqual(r(600, 0, 400, 300));
  });
});

describe("resizeBy on a snapped window", () => {
  const maxed = { maxSize: { width: 450, height: 10000 } };

  it("moves the line and the neighbour, with one notification", () => {
    const m = halves();
    const listener = vi.fn();
    m.subscribe(listener);
    m.resizeBy("a", { width: 40, height: 0 });
    expect(snapshotRect(m, "a")).toEqual(r(0, 0, 540, 600));
    expect(snapshotRect(m, "b")).toEqual(r(540, 0, 460, 600));
    expect(m.getSnapshot().windows.a?.stage).toBe("snapped");
    expect(m.getSnapshot().windows.b?.stage).toBe("snapped");
    expect(listener).toHaveBeenCalledTimes(1);
    m.resizeBy("b", { width: 40, height: 0 });
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
  });

  it("frees a half that is resized in height", () => {
    const m = halves();
    m.resizeBy("a", { width: 0, height: -40 });
    expect(m.getSnapshot().windows.a).toMatchObject({ stage: "normal", rect: r(0, 0, 500, 560) });
    expect(snapshotRect(m, "b")).toEqual(r(500, 0, 500, 600));
  });

  it("moves the line between two quarters", () => {
    const m = setup([at("a"), at("c")]);
    m.snap("a", "top-left");
    m.snap("c", "bottom-left");
    m.resizeBy("a", { width: 0, height: 30 });
    expect(snapshotRect(m, "a")).toEqual(r(0, 0, 500, 330));
    expect(snapshotRect(m, "c")).toEqual(r(0, 330, 500, 270));
  });

  it("moves both lines of a quarter alone", () => {
    const m = setup([at("d")]);
    m.snap("d", "bottom-right");
    m.resizeBy("d", { width: 20, height: 20 });
    expect(snapshotRect(m, "d")).toEqual(r(480, 280, 520, 320));
  });

  it("stops at a neighbour's limits and changes nothing when the line cannot move", () => {
    const m = halves(undefined, maxed);
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.resizeBy("a", { width: -100, height: 0 });
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    m.resizeBy("a", { width: 100, height: 0 });
    expect(snapshotRect(m, "a")).toEqual(r(0, 0, 600, 600));
    expect(snapshotRect(m, "b")).toEqual(r(600, 0, 400, 600));
  });

  it("changes nothing for a zero delta", () => {
    const m = halves();
    const before = m.getSnapshot();
    m.resizeBy("a", { width: 0, height: 0 });
    expect(m.getSnapshot()).toBe(before);
  });

  it("does not move a line that is already past its range, not even by a rounding error", () => {
    const m = createWindowManager();
    m.setBounds({ width: 857, height: 600 });
    m.register(at("a"));
    m.register(at("b"));
    m.snap("a", "left");
    m.snap("b", "right");
    m.setZoneSplit({ x: 0.6 });
    // The right window now needs more than its zone has: the line is outside its range.
    m.configure("b", { minSize: { width: 400, height: 80 } });
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.resizeBy("a", { width: 10, height: 0 });
    expect(m.getSnapshot()).toBe(before);
    expect(m.getSnapshot().zoneSplit.x).toBe(0.6);
    expect(listener).not.toHaveBeenCalled();
  });

  it("frees a snapped window that is closed", () => {
    const m = halves();
    m.close("a");
    m.resizeBy("a", { width: 40, height: 0 });
    expect(m.getSnapshot().windows.a?.stage).toBe("normal");
  });

  it("brings a minimized window back under the moved line", () => {
    const m = setup([at("a"), at("c")]);
    m.snap("a", "left");
    m.snap("c", "right");
    m.minimize("c");
    m.resizeBy("a", { width: 100, height: 0 });
    m.restore("c");
    expect(snapshotRect(m, "c")).toEqual(r(600, 0, 400, 600));
  });
});

describe("a third window snapped during a linked drag", () => {
  it("is followed by the drag from then on", () => {
    const m = setup([at("a"), at("b"), at("c")]);
    m.snap("a", "left");
    m.snap("b", "top-right");
    const g = begin(m, "a", "right");
    g.update({ x: 600, y: 300 });
    m.snap("c", "bottom-right");
    g.update({ x: 650, y: 300 });
    expect(m.getRect("c")).toEqual(r(650, 300, 350, 300));
    expect(m.getRect("b")).toEqual(r(650, 0, 350, 300));
    g.commit();
    expect(m.getSnapshot().zoneSplit.x).toBe(0.65);
  });
});

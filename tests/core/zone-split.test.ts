import { describe, expect, it, vi } from "vitest";
import { createWindowManager } from "../../src/core/store";
import type { WindowConfig, WindowManagerOptions } from "../../src/core/manager-types";
import { landingRect } from "../../src/core/transitions";
import { DEFAULT_ZONE_SPLIT, type Rect, type Size } from "../../src/core/types";

const B: Size = { width: 1000, height: 600 };
const R: Rect = { x: 100, y: 100, width: 300, height: 200 };

function setup(configs: WindowConfig[] = [], options?: WindowManagerOptions) {
  const manager = createWindowManager(options);
  manager.setBounds(B);
  for (const config of configs) manager.register(config);
  return manager;
}

const at = (id: string, rect: Rect = R): WindowConfig => ({
  id,
  open: true,
  size: { width: rect.width, height: rect.height },
  position: { x: rect.x, y: rect.y },
});

const four = () => setup(["a", "b", "c", "d"].map((id) => at(id)));
const rectOf = (m: ReturnType<typeof four>, id: string) => m.getSnapshot().windows[id]?.rect;
const r = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

describe("the zone lines in the state", () => {
  it("start at the middle and keep their identity through other actions", () => {
    const m = four();
    const split = m.getSnapshot().zoneSplit;
    expect(split).toEqual(DEFAULT_ZONE_SPLIT);
    m.moveBy("a", { x: 5, y: 0 });
    expect(m.getSnapshot().zoneSplit).toBe(split);
  });
});

describe("setZoneSplit", () => {
  it("moves a line and the snapped window with it, with one notification", () => {
    const m = four();
    m.snap("a", "left");
    const listener = vi.fn();
    m.subscribe(listener);
    m.setZoneSplit({ x: 0.6 });
    expect(m.getSnapshot().zoneSplit.x).toBe(0.6);
    expect(rectOf(m, "a")).toEqual(r(0, 0, 600, 600));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("ignores what does not change or does not read", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.setZoneSplit({ x: 0.6 });
    m.setZoneSplit({ x: NaN, yLeft: 0, yRight: 1 });
    m.setZoneSplit({ x: 1.5 });
    m.setZoneSplit({ x: -0.1 });
    m.setZoneSplit(null as never);
    m.setZoneSplit("x" as never);
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("applies the keys that read and drops the others", () => {
    const m = four();
    m.setZoneSplit({ x: 0.7, yLeft: 2 });
    expect(m.getSnapshot().zoneSplit).toEqual({ x: 0.7, yLeft: 0.5, yRight: 0.5 });
  });

  it("does nothing before the surface is measured", () => {
    const m = createWindowManager();
    m.setZoneSplit({ x: 0.6 });
    expect(m.getSnapshot().zoneSplit).toEqual(DEFAULT_ZONE_SPLIT);
  });

  it("brings a closed window back in its zone under the new line", () => {
    const m = four();
    m.snap("a", "left");
    m.close("a");
    m.setZoneSplit({ x: 0.6 });
    m.open("a");
    expect(rectOf(m, "a")).toEqual(r(0, 0, 600, 600));
  });

  it("brings a minimized window back in its zone under the new line", () => {
    const m = four();
    m.snap("a", "left");
    m.minimize("a");
    m.setZoneSplit({ x: 0.6 });
    m.restore("a");
    expect(rectOf(m, "a")).toEqual(r(0, 0, 600, 600));
  });

  it("stops a line at the limits of the window it would squeeze", () => {
    const m = setup([{ ...at("a"), maxSize: { width: 700, height: 10000 } }]);
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.9 });
    expect(m.getSnapshot().zoneSplit.x).toBe(0.7);
    const other = setup([{ ...at("b"), minSize: { width: 300, height: 80 } }]);
    other.snap("b", "right");
    other.setZoneSplit({ x: 0.9 });
    expect(other.getSnapshot().zoneSplit.x).toBe(0.7);
  });
});

describe("entering a zone", () => {
  it("keeps a line another window holds", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    m.snap("b", "right");
    expect(rectOf(m, "b")).toEqual(r(600, 0, 400, 600));
    expect(m.getSnapshot().zoneSplit.x).toBe(0.6);
  });

  it("resets a line when the window that held it left its zone", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    m.restore("a");
    m.snap("b", "right");
    expect(rectOf(m, "b")).toEqual(r(500, 0, 500, 600));
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
  });

  it("still counts a minimized window as holding its line", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    m.minimize("a");
    m.snap("b", "right");
    expect(rectOf(m, "b")).toEqual(r(600, 0, 400, 600));
  });

  it("does not count a closed window, so the first snap after closing everything is a half", () => {
    const m = four();
    m.snap("a", "left");
    m.snap("b", "right");
    m.setZoneSplit({ x: 0.7 });
    m.close("a");
    m.close("b");
    m.snap("c", "right");
    expect(rectOf(m, "c")).toEqual(r(500, 0, 500, 600));
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
    // The closed windows were refitted under the new line, so reopening one lands in the half.
    m.open("a");
    expect(rectOf(m, "a")).toEqual(r(0, 0, 500, 600));
  });

  it("does not count a window that was closed while minimized from snapped", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    m.minimize("a");
    m.close("a");
    m.snap("b", "right");
    expect(rectOf(m, "b")).toEqual(r(500, 0, 500, 600));
  });

  it("does not count a window that is not registered", () => {
    const m = setup([at("b")]);
    const unregister = m.register(at("a"));
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    unregister({ forget: true });
    m.snap("b", "right");
    expect(rectOf(m, "b")).toEqual(r(500, 0, 500, 600));
  });

  it("resets the middle line when nothing is snapped", () => {
    const m = four();
    m.setZoneSplit({ x: 0.7 });
    expect(m.getSnapshot().zoneSplit.x).toBe(0.7);
    m.snap("a", "left");
    expect(m.getSnapshot().zoneSplit.x).toBe(0.5);
    expect(rectOf(m, "a")).toEqual(r(0, 0, 500, 600));
  });

  it("resets a horizontal line only when no other window on that side holds it", () => {
    const m = four();
    m.snap("a", "top-left");
    m.setZoneSplit({ yLeft: 0.25 });
    m.snap("b", "bottom-left");
    expect(m.getSnapshot().zoneSplit.yLeft).toBe(0.25);
    expect(rectOf(m, "b")).toEqual(r(0, 150, 500, 450));

    const n = four();
    n.snap("a", "top-left");
    n.setZoneSplit({ yLeft: 0.25 });
    n.restore("a");
    n.snap("b", "bottom-left");
    expect(n.getSnapshot().zoneSplit.yLeft).toBe(0.5);
  });

  it("changes nothing for a window that is already in the zone", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    const before = m.getSnapshot();
    const listener = vi.fn();
    m.subscribe(listener);
    m.snap("a", "left");
    expect(m.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("applies the same reset to a drop", () => {
    const m = four();
    m.setOptions({ snap: { zones: true } });
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    const gesture = m.beginGesture("b", "move", { x: 150, y: 110 });
    gesture?.update({ x: 999, y: 300 });
    gesture?.commit();
    expect(m.getSnapshot().windows.b).toMatchObject({ stage: "snapped", zone: "right" });
    expect(rectOf(m, "b")).toEqual(r(600, 0, 400, 600));
  });
});

describe("landingRect", () => {
  it("is where the window would land, not where the zone is", () => {
    const m = four();
    m.snap("a", "left");
    m.setZoneSplit({ x: 0.6 });
    expect(landingRect(m.getSnapshot(), "b", "right")).toEqual(r(600, 0, 400, 600));
    expect(landingRect(m.getSnapshot(), "a", "right")).toEqual(r(500, 0, 500, 600));
  });
});

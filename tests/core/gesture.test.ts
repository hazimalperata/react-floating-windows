import { describe, expect, it, vi } from "vitest";
import { createWindowManager } from "../../src/core/store";
import type { WindowManagerOptions, WindowConfig } from "../../src/core/manager-types";
import { cascadePosition, tileRects } from "../../src/core/geometry/arrange";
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

/** Windows `a` at R and `b` at RB, both open. */
const pair = (options?: WindowManagerOptions) => setup([at("a"), at("b", RB)], options);

describe("moving", () => {
  it("begins a gesture, activates the window and sets the gesture state", () => {
    const m = pair();
    const listener = vi.fn();
    m.subscribe(listener);
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    expect(gesture).not.toBeNull();
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getSnapshot().gesture).toEqual({
      id: "a",
      kind: "move",
      direction: null,
      dropTarget: null,
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("moves the live rectangle only, and writes it on commit", () => {
    const m = pair();
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    const states = vi.fn();
    const rects = vi.fn();
    m.subscribe(states);
    m.subscribeRect("a", rects);
    const before = m.getSnapshot();
    gesture?.update({ x: 170, y: 140 });
    expect(m.getRect("a")).toEqual({ x: 120, y: 130, width: 300, height: 200 });
    expect(m.getSnapshot()).toBe(before);
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
    expect(rects).toHaveBeenCalledTimes(1);
    expect(states).not.toHaveBeenCalled();

    gesture?.commit();
    expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 120, y: 130 });
    expect(m.getSnapshot().gesture).toBeNull();
    expect(states).toHaveBeenCalledTimes(1);
  });

  it("restores the start rectangle on cancel", () => {
    const m = pair();
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 170, y: 140 });
    gesture?.cancel();
    expect(m.getRect("a")).toEqual(R);
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
    expect(m.getSnapshot().gesture).toBeNull();
  });

  it("returns null for an unknown id, a closed window, a minimized one and a second gesture", () => {
    const m = setup([at("a"), at("b", RB), at("c", R, { open: false }), at("d")]);
    m.minimize("d");
    expect(m.beginGesture("x", "move", { x: 0, y: 0 })).toBeNull();
    expect(m.beginGesture("c", "move", { x: 0, y: 0 })).toBeNull();
    expect(m.beginGesture("d", "move", { x: 0, y: 0 })).toBeNull();
    expect(m.beginGesture("a", "move", { x: 150, y: 110 })).not.toBeNull();
    const during = m.getSnapshot();
    expect(m.beginGesture("b", "move", { x: 510, y: 110 })).toBeNull();
    expect(m.getSnapshot()).toBe(during);
  });

  it("returns null for a window that is not placed yet", () => {
    const m = createWindowManager();
    m.register(at("a"));
    expect(m.beginGesture("a", "move", { x: 0, y: 0 })).toBeNull();
  });

  it("ignores geometry actions on its own window and still serves the others", () => {
    const m = pair();
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    const before = m.getSnapshot();
    m.moveTo("a", { x: 0, y: 0 });
    m.moveBy("a", { x: 5, y: 5 });
    m.resizeTo("a", { width: 150, height: 150 });
    m.resizeBy("a", { width: 5, height: 5 });
    m.setRect("a", { x: 0, y: 0, width: 150, height: 150 });
    expect(m.getSnapshot()).toBe(before);
    m.moveTo("b", { x: 10, y: 10 });
    expect(m.getSnapshot().windows.b?.rect).toMatchObject({ x: 10, y: 10 });
    gesture?.cancel();
  });

  it("snaps to the edge of another window", () => {
    const m = pair({ snap: { windows: true } });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 245, y: 110 });
    expect(m.getRect("a")?.x).toBe(200);
  });

  it("uses the window's own snap config on top of the manager's", () => {
    // Raw x is 190: the manager's grid alone gives 180, b's left edge at 500 pulls it to 200.
    const gridOnly = setup([at("a"), at("b", RB)], { snap: { grid: 30 } });
    const plain = gridOnly.beginGesture("a", "move", { x: 150, y: 110 });
    plain?.update({ x: 240, y: 110 });
    expect(gridOnly.getRect("a")?.x).toBe(180);
    plain?.cancel();

    const m = setup([at("a", R, { snap: { windows: true } }), at("b", RB)], {
      snap: { grid: 30 },
    });
    const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
    gesture?.update({ x: 240, y: 110 });
    expect(m.getRect("a")?.x).toBe(200);
    gesture?.cancel();

    const off = setup([at("a", R, { snap: false }), at("b", RB)], { snap: { windows: true } });
    const second = off.beginGesture("a", "move", { x: 150, y: 110 });
    second?.update({ x: 245, y: 110 });
    expect(off.getRect("a")?.x).toBe(195);
  });

  describe("a pointer beyond the surface", () => {
    it.each(["titlebar", "full"] as const)(
      "keeps the point the window was grabbed by on the surface in %s mode",
      (keepInBounds) => {
        const m = setup([at("a", { x: 100, y: 100, width: 340, height: 200 })], { keepInBounds });
        // Grabbed 200 px into the window.
        const gesture = m.beginGesture("a", "move", { x: 300, y: 150 });
        gesture?.update({ x: -500, y: 150 });
        const { x, width } = m.getRect("a") ?? { x: NaN, width: NaN };
        expect(width).toBe(340);
        // In "full" mode the window cannot go left of 0 anyway.
        expect(x).toBe(keepInBounds === "full" ? 0 : -200);
      },
    );

    it("stops a window pulled far below the area where the clamp stops it", () => {
      const m = pair();
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 150, y: 600 });
      const atEdge = m.getRect("a");
      gesture?.update({ x: 150, y: 5000 });
      expect(m.getRect("a")).toEqual(atEdge);
      expect(atEdge?.y).toBe(B.height - 32);
    });

    it("still offers the left zone to a pointer beyond the left edge", () => {
      const m = pair({ snap: { zones: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 300 });
      gesture?.update({ x: -500, y: 300 });
      expect(m.getSnapshot().gesture?.dropTarget).toBe("left");
      gesture?.commit();
      expect(m.getSnapshot().windows.a).toMatchObject({ stage: "snapped", zone: "left" });
    });
  });

  describe("drop targets", () => {
    it("reports a zone once per change and applies it on commit", () => {
      const m = pair({ snap: { zones: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      const states = vi.fn();
      m.subscribe(states);
      gesture?.update({ x: 5, y: 300 });
      expect(m.getSnapshot().gesture?.dropTarget).toBe("left");
      expect(states).toHaveBeenCalledTimes(1);
      gesture?.update({ x: 8, y: 310 });
      expect(states).toHaveBeenCalledTimes(1);

      gesture?.commit();
      expect(m.getSnapshot().windows.a).toMatchObject({
        stage: "snapped",
        zone: "left",
        rect: { x: 0, y: 0, width: 400, height: 600 },
        restoreRect: { width: 300, height: 200 },
      });
      expect(m.getRect("a")).toEqual({ x: 0, y: 0, width: 400, height: 600 });
    });

    it("maximizes at the top edge", () => {
      const m = pair({ snap: { zones: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 400, y: 5 });
      gesture?.commit();
      expect(m.getSnapshot().windows.a?.stage).toBe("maximized");
    });

    it("reports nothing when zones are off for the window", () => {
      const m = setup([at("a", R, { snap: false }), at("b", RB)], { snap: { zones: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 5, y: 300 });
      expect(m.getSnapshot().gesture?.dropTarget).toBeNull();
    });

    it("clears the target when the pointer leaves the zone", () => {
      const m = pair({ snap: { zones: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 5, y: 300 });
      gesture?.update({ x: 300, y: 300 });
      expect(m.getSnapshot().gesture?.dropTarget).toBeNull();
      gesture?.commit();
      expect(m.getSnapshot().windows.a?.stage).toBe("normal");
    });
  });

  describe("tearing off", () => {
    const maximized = () => {
      const m = pair();
      m.maximize("a");
      return m;
    };

    it("takes the old size and keeps the pointer's place on the window", () => {
      const m = maximized();
      const gesture = m.beginGesture("a", "move", { x: 400, y: 10 });
      const states = vi.fn();
      m.subscribe(states);
      gesture?.update({ x: 400, y: 60 });
      expect(m.getSnapshot().windows.a).toMatchObject({
        stage: "normal",
        zone: null,
        restoreRect: null,
      });
      expect(m.getRect("a")).toEqual({ x: 250, y: 50, width: 300, height: 200 });
      expect(states).toHaveBeenCalledTimes(1);
      gesture?.update({ x: 410, y: 60 });
      expect(m.getRect("a")).toEqual({ x: 260, y: 50, width: 300, height: 200 });
      expect(states).toHaveBeenCalledTimes(1);
    });

    it("restores the maximized state when cancelled after the tear-off", () => {
      const m = maximized();
      const before = m.getSnapshot().windows.a;
      const gesture = m.beginGesture("a", "move", { x: 400, y: 10 });
      gesture?.update({ x: 400, y: 60 });
      gesture?.cancel();
      expect(m.getSnapshot().windows.a).toEqual(before);
      expect(m.getRect("a")).toEqual({ x: 0, y: 0, ...B });
      expect(m.getSnapshot().gesture).toBeNull();
    });

    it("keeps the torn size as the restore size when it ends in a zone", () => {
      const m = setup([at("a"), at("b", RB)], { snap: { zones: true } });
      m.maximize("a");
      const gesture = m.beginGesture("a", "move", { x: 400, y: 10 });
      gesture?.update({ x: 400, y: 60 });
      gesture?.update({ x: 790, y: 300 });
      gesture?.commit();
      expect(m.getSnapshot().windows.a).toMatchObject({
        stage: "snapped",
        zone: "right",
        restoreRect: { width: 300, height: 200 },
      });
    });

    it("leaves a maximized window alone when nothing moved", () => {
      const m = maximized();
      const gesture = m.beginGesture("a", "move", { x: 400, y: 10 });
      gesture?.commit();
      expect(m.getSnapshot().windows.a?.stage).toBe("maximized");
      expect(m.getSnapshot().gesture).toBeNull();
    });
  });

  describe("the end of a gesture", () => {
    it("ignores a handle kept across unregister and a new registration of the same id", () => {
      const m = setup([at("a")]);
      const unregister = m.register(at("b", RB));
      const old = m.beginGesture("b", "move", { x: 550, y: 110 });
      unregister();
      m.register(at("b", RB));
      const before = m.getSnapshot();
      const rects = vi.fn();
      m.subscribeRect("b", rects);
      old?.update({ x: 600, y: 200 });
      old?.commit();
      old?.cancel();
      expect(m.getSnapshot()).toBe(before);
      expect(rects).not.toHaveBeenCalled();
      expect(m.getRect("b")).toEqual(RB);
      expect(m.beginGesture("b", "move", { x: 550, y: 110 })).not.toBeNull();
    });

    it("ends cleanly when the window closes, once", () => {
      const m = pair();
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 170, y: 140 });
      const states = vi.fn();
      m.subscribe(states);
      m.close("a");
      expect(states).toHaveBeenCalledTimes(1);
      expect(m.getSnapshot().gesture).toBeNull();
      expect(m.getSnapshot().windows.a).toMatchObject({ open: false, rect: R });
      expect(m.getRect("a")).toEqual(R);
      const after = m.getSnapshot();
      gesture?.update({ x: 300, y: 300 });
      gesture?.commit();
      gesture?.cancel();
      expect(m.getSnapshot()).toBe(after);
      expect(states).toHaveBeenCalledTimes(1);
    });

    it("ends cleanly when the window unregisters", () => {
      const m = createWindowManager();
      m.setBounds(B);
      const unregister = m.register(at("a"));
      m.register(at("b", RB));
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 170, y: 140 });
      expect(() => unregister()).not.toThrow();
      expect(m.getSnapshot().gesture).toBeNull();
      expect(m.getSnapshot().windows.a).toBeUndefined();
      const after = m.getSnapshot();
      expect(() => {
        gesture?.update({ x: 300, y: 300 });
        gesture?.commit();
      }).not.toThrow();
      expect(m.getSnapshot()).toBe(after);
      // The state kept for the id is the one from before the gesture, not where it was dragged.
      m.register(at("a", { x: 0, y: 0, width: 300, height: 200 }));
      expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 100, y: 100 });
    });

    it("does nothing on a second commit, or on update and cancel after commit", () => {
      const m = pair();
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 170, y: 140 });
      gesture?.commit();
      const after = m.getSnapshot();
      const states = vi.fn();
      m.subscribe(states);
      gesture?.commit();
      gesture?.update({ x: 500, y: 500 });
      gesture?.cancel();
      expect(m.getSnapshot()).toBe(after);
      expect(states).not.toHaveBeenCalled();
      expect(m.getRect("a")).toMatchObject({ x: 120, y: 130 });
    });

    it("ends cleanly when a rectangle listener closes the window during a frame", () => {
      const m = pair({ snap: { zones: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      let closed = false;
      m.subscribeRect("a", () => {
        if (closed) return;
        closed = true;
        m.close("a");
      });
      // Into the left zone: the same frame also changes the drop target.
      gesture?.update({ x: 5, y: 300 });
      const s = m.getSnapshot();
      expect(s.gesture).toBeNull();
      expect(s.windows.a).toMatchObject({ open: false, stage: "normal", rect: R });
      expect(m.getRect("a")).toEqual(R);
      const after = m.getSnapshot();
      gesture?.update({ x: 300, y: 300 });
      gesture?.commit();
      expect(m.getSnapshot()).toBe(after);
      expect(m.beginGesture("b", "move", { x: 510, y: 110 })).not.toBeNull();
    });

    it("keeps the maximized state when a listener closes the window on the tear-off frame", () => {
      const m = pair();
      m.maximize("a");
      const gesture = m.beginGesture("a", "move", { x: 400, y: 10 });
      let closed = false;
      m.subscribeRect("a", () => {
        if (closed) return;
        closed = true;
        m.close("a");
      });
      gesture?.update({ x: 400, y: 60 });
      expect(m.getSnapshot().gesture).toBeNull();
      expect(m.getSnapshot().windows.a).toMatchObject({
        open: false,
        stage: "maximized",
        restoreRect: R,
        rect: { x: 0, y: 0, ...B },
      });
    });

    it("allows a new gesture after the last one ended", () => {
      const m = pair();
      m.beginGesture("a", "move", { x: 150, y: 110 })?.cancel();
      expect(m.beginGesture("b", "move", { x: 510, y: 110 })).not.toBeNull();
    });
  });

  describe("actions that interrupt a gesture", () => {
    it.each([
      ["maximize", (m: ReturnType<typeof pair>) => m.maximize("a"), "maximized"],
      ["toggleMaximize", (m: ReturnType<typeof pair>) => m.toggleMaximize("a"), "maximized"],
      ["minimize", (m: ReturnType<typeof pair>) => m.minimize("a"), "minimized"],
      ["snap", (m: ReturnType<typeof pair>) => m.snap("a", "left"), "snapped"],
      ["restore", (m: ReturnType<typeof pair>) => m.restore("a"), "normal"],
    ])("%s cancels the gesture first and then applies", (_name, act, stage) => {
      const m = pair();
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 170, y: 140 });
      const states = vi.fn();
      m.subscribe(states);
      act(m);
      expect(m.getSnapshot().gesture).toBeNull();
      expect(m.getSnapshot().windows.a?.stage).toBe(stage);
      expect(states).toHaveBeenCalledTimes(1);
      if (stage === "normal") expect(m.getRect("a")).toEqual(R);
      const after = m.getSnapshot();
      gesture?.commit();
      expect(m.getSnapshot()).toBe(after);
    });

    it("notifies even when the interrupting action changes nothing by itself", () => {
      const m = pair();
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 170, y: 140 });
      const states = vi.fn();
      m.subscribe(states);
      m.restore("a");
      expect(states).toHaveBeenCalledTimes(1);
      expect(m.getRect("a")).toEqual(R);
    });

    it("lets tile, cascade and setLayout cancel a running gesture", () => {
      for (const act of [
        (m: ReturnType<typeof pair>) => m.tile(),
        (m: ReturnType<typeof pair>) => m.cascade(),
        // A layout that changes something; one that changes nothing leaves the gesture alone.
        (m: ReturnType<typeof pair>) => {
          const layout = m.getLayout();
          const entry = layout.windows.a;
          if (entry === undefined) throw new Error("no entry for a");
          m.setLayout({
            ...layout,
            windows: { ...layout.windows, a: { ...entry, rect: { ...entry.rect, x: 0, y: 0 } } },
          });
        },
      ]) {
        const m = pair();
        const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
        gesture?.update({ x: 170, y: 140 });
        act(m);
        expect(m.getSnapshot().gesture).toBeNull();
        const after = m.getSnapshot();
        gesture?.commit();
        expect(m.getSnapshot()).toBe(after);
      }
    });
  });

  describe("when the surface changes during a gesture", () => {
    it("keeps the gesture, clamps against the new bounds and fits the window on commit", () => {
      const m = pair({ keepInBounds: "full" });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      m.setBounds({ width: 400, height: 600 });
      expect(m.getSnapshot().gesture).not.toBeNull();
      gesture?.update({ x: 450, y: 110 });
      expect(m.getRect("a")).toMatchObject({ x: 100 });
      gesture?.commit();
      expect(m.getSnapshot().windows.a?.rect).toMatchObject({ x: 100, width: 300 });
      expect(m.getSnapshot().windows.b?.rect.x).toBeLessThanOrEqual(200);
    });

    it("fits the restored rectangle for the new bounds on cancel", () => {
      const m = pair({ keepInBounds: "full" });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      gesture?.update({ x: 170, y: 140 });
      m.setBounds({ width: 350, height: 600 });
      gesture?.cancel();
      expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 50, y: 100, width: 300, height: 200 });
      expect(m.getRect("a")).toEqual({ x: 50, y: 100, width: 300, height: 200 });
    });

    it("picks up new limits from configure", () => {
      const m = pair();
      const gesture = m.beginGesture("a", { resize: "right" }, { x: 400, y: 200 });
      m.configure("a", { maxSize: { width: 320, height: 500 } });
      gesture?.update({ x: 600, y: 200 });
      expect(m.getRect("a")?.width).toBe(320);
    });

    it("picks up a window's own snapping from configure", () => {
      const m = pair({ snap: { windows: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      m.configure("a", { snap: false });
      gesture?.update({ x: 245, y: 110 });
      expect(m.getRect("a")?.x).toBe(195);
    });

    // Raw x of a is 195, so its right edge at 495 lies within the threshold of b's left edge.
    const away: [string, (m: ReturnType<typeof pair>, unregisterB: () => void) => void][] = [
      ["closes", (m) => m.close("b")],
      ["is minimized", (m) => m.minimize("b")],
      ["unregisters", (_m, unregisterB) => unregisterB()],
    ];

    it.each(away)("stops snapping to a window that %s during the drag", (_name, remove) => {
      const m = setup([at("a")], { snap: { windows: true } });
      const unregisterB = m.register(at("b", RB));
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      remove(m, unregisterB);
      gesture?.update({ x: 245, y: 110 });
      expect(m.getRect("a")?.x).toBe(195);
    });

    it("starts snapping to a window that opens during the drag", () => {
      const m = setup([at("a"), at("b", RB, { open: false })], { snap: { windows: true } });
      const gesture = m.beginGesture("a", "move", { x: 150, y: 110 });
      m.open("b");
      gesture?.update({ x: 245, y: 110 });
      expect(m.getRect("a")?.x).toBe(200);
    });

    it("cancels back to the exact rectangle when nothing underneath changed", () => {
      const m = setup([at("v", { x: 100, y: 100, width: 260, height: 200 }, { aspectRatio: 1.3 })]);
      // A height-driven resize leaves 132.6 x 102, and 132.6 / 1.3 is not exactly 102.
      const resize = m.beginGesture("v", { resize: "bottom" }, { x: 200, y: 300 });
      resize?.update({ x: 200, y: 202 });
      resize?.commit();
      const before = m.getSnapshot();
      expect(before.windows.v?.rect).toEqual({ x: 100, y: 100, width: 132.6, height: 102 });
      const move = m.beginGesture("v", "move", { x: 150, y: 110 });
      move?.update({ x: 300, y: 200 });
      move?.cancel();
      expect(m.getSnapshot().windows.v?.rect).toBe(before.windows.v?.rect);
    });
  });
});

describe("resizing", () => {
  it("resizes the live rectangle and writes it on commit", () => {
    const m = pair();
    const gesture = m.beginGesture("a", { resize: "right" }, { x: 400, y: 200 });
    expect(m.getSnapshot().gesture).toEqual({
      id: "a",
      kind: "resize",
      direction: "right",
      dropTarget: null,
    });
    const before = m.getSnapshot();
    gesture?.update({ x: 450, y: 200 });
    expect(m.getRect("a")?.width).toBe(350);
    expect(m.getSnapshot()).toBe(before);
    gesture?.commit();
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 100, y: 100, width: 350, height: 200 });
  });

  it("stops at the surface edge when dragging the left edge far out", () => {
    const m = pair();
    const gesture = m.beginGesture("a", { resize: "left" }, { x: 100, y: 200 });
    gesture?.update({ x: -400, y: 200 });
    expect(m.getRect("a")).toMatchObject({ x: 0, width: 400 });
  });

  it("returns the start rectangle on cancel", () => {
    const m = pair();
    const gesture = m.beginGesture("a", { resize: "bottom-right" }, { x: 400, y: 300 });
    gesture?.update({ x: 450, y: 350 });
    gesture?.cancel();
    expect(m.getRect("a")).toEqual(R);
    expect(m.getSnapshot().windows.a?.rect).toEqual(R);
  });

  it("snaps the resized edge to the grid", () => {
    const m = pair({ snap: { grid: 20 } });
    const gesture = m.beginGesture("a", { resize: "right" }, { x: 400, y: 200 });
    gesture?.update({ x: 393, y: 200 });
    expect(m.getRect("a")?.width).toBe(300);
  });

  it("leaves the snapped stage on the first update, and cancel brings it back", () => {
    const m = pair({ snap: { linkedResize: false } });
    m.snap("a", "left");
    const snapped = m.getSnapshot().windows.a;
    const gesture = m.beginGesture("a", { resize: "right" }, { x: 400, y: 300 });
    const states = vi.fn();
    m.subscribe(states);
    gesture?.update({ x: 420, y: 300 });
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "normal",
      zone: null,
      restoreRect: null,
      rect: snapped?.rect,
    });
    expect(m.getRect("a")?.width).toBe(420);
    expect(states).toHaveBeenCalledTimes(1);
    gesture?.update({ x: 430, y: 300 });
    expect(states).toHaveBeenCalledTimes(1);
    gesture?.cancel();
    expect(m.getSnapshot().windows.a).toEqual(snapped);
    expect(m.getRect("a")).toEqual(snapped?.rect);
  });

  it("commits a resize of a snapped window as a normal one", () => {
    const m = pair({ snap: { linkedResize: false } });
    m.snap("a", "left");
    const gesture = m.beginGesture("a", { resize: "right" }, { x: 400, y: 300 });
    gesture?.update({ x: 420, y: 300 });
    gesture?.commit();
    expect(m.getSnapshot().windows.a).toMatchObject({ stage: "normal", rect: { width: 420 } });
  });

  it("refuses to resize a maximized window", () => {
    const m = pair();
    m.maximize("a");
    expect(m.beginGesture("a", { resize: "right" }, { x: 800, y: 300 })).toBeNull();
    expect(m.getSnapshot().gesture).toBeNull();
  });

  describe("snapping gives way to the limits", () => {
    it("keeps the minimum width when the grid line is below it", () => {
      const m = setup([at("a", { x: 0, y: 100, width: 300, height: 200 })], {
        snap: { grid: 100 },
      });
      const gesture = m.beginGesture("a", { resize: "right" }, { x: 300, y: 200 });
      gesture?.update({ x: 140, y: 200 });
      expect(m.getRect("a")?.width).toBe(120);
      gesture?.commit();
      expect(m.getSnapshot().windows.a?.rect.width).toBe(120);
    });

    it("keeps the aspect ratio", () => {
      const m = setup([at("v", { x: 100, y: 100, width: 400, height: 200 }, { aspectRatio: 2 })], {
        snap: { grid: 50 },
      });
      const gesture = m.beginGesture("v", { resize: "right" }, { x: 500, y: 200 });
      gesture?.update({ x: 530, y: 200 });
      const rect = m.getRect("v");
      expect(rect).toEqual({ x: 100, y: 100, width: 450, height: 225 });
      gesture?.update({ x: 530, y: 260 });
      expect((rect?.width ?? 0) / (rect?.height ?? 1)).toBe(2);
    });

    it("keeps the window inside the bounds when the grid line is outside them", () => {
      const m = setup([at("a", { x: 0, y: 0, width: 300, height: 200 })], { snap: { grid: 20 } });
      m.setBounds({ width: 790, height: 600 });
      const gesture = m.beginGesture("a", { resize: "right" }, { x: 300, y: 100 });
      gesture?.update({ x: 2000, y: 100 });
      const rect = m.getRect("a");
      expect((rect?.x ?? 0) + (rect?.width ?? 0)).toBe(790);
    });
  });

  describe("in titlebar mode", () => {
    const titlebar = (rect: Rect, options: WindowManagerOptions = {}) =>
      setup([at("a", rect)], { keepInBounds: "titlebar", ...options });

    it("keeps the title bar on the surface when the left edge is dragged far right", () => {
      const m = titlebar({ x: 700, y: 100, width: 300, height: 200 });
      const gesture = m.beginGesture("a", { resize: "left" }, { x: 700, y: 200 });
      gesture?.update({ x: 900, y: 200 });
      gesture?.commit();
      // The minimum width wins and the window moves back so 64 px of its title bar stay reachable.
      expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 736, y: 100, width: 120, height: 200 });
    });

    it("keeps the title bar on the surface when the top edge is dragged far down", () => {
      const m = titlebar({ x: 100, y: 500, width: 300, height: 400 });
      const gesture = m.beginGesture("a", { resize: "top" }, { x: 200, y: 500 });
      gesture?.update({ x: 200, y: 900 });
      gesture?.commit();
      expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 100, y: 568, width: 300, height: 80 });
    });

    it("does not jump on the first frame of a window that sticks out on the left", () => {
      const m = titlebar({ x: -100, y: 100, width: 300, height: 200 });
      const gesture = m.beginGesture("a", { resize: "left" }, { x: -100, y: 200 });
      gesture?.update({ x: -99, y: 200 });
      expect(m.getRect("a")).toEqual({ x: -99, y: 100, width: 299, height: 200 });
    });

    it("uses a custom grab area", () => {
      const m = titlebar(
        { x: 700, y: 100, width: 300, height: 200 },
        { grabArea: { width: 200, height: 50 } },
      );
      const gesture = m.beginGesture("a", { resize: "left" }, { x: 700, y: 200 });
      gesture?.update({ x: 900, y: 200 });
      // The grab area is wider than the window, so the whole window must stay reachable.
      expect(m.getRect("a")).toEqual({ x: 680, y: 100, width: 120, height: 200 });
    });

    it("keeps a reachable window on a surface smaller than the grab area", () => {
      const m = titlebar({ x: 0, y: 0, width: 300, height: 200 });
      m.setBounds({ width: 50, height: 20 });
      const start = m.getSnapshot().windows.a?.rect;
      const gesture = m.beginGesture("a", { resize: "left" }, { x: start?.x ?? 0, y: 10 });
      gesture?.update({ x: 400, y: 10 });
      const rect = m.getRect("a");
      // 64 px of title bar cannot fit into 50 px: the window covers the surface from the left.
      expect(rect).toMatchObject({ width: 120 });
      expect(rect?.x).toBeGreaterThanOrEqual(64 - 120);
      expect(rect?.x).toBeLessThanOrEqual(0);
      expect(rect?.y).toBe(0);
    });
  });
});

describe("arranging", () => {
  const sized = (id: string, extra: Partial<WindowConfig> = {}): WindowConfig => ({
    id,
    open: true,
    size: { width: 300, height: 200 },
    ...extra,
  });

  it("tiles open windows in stacking order and leaves closed and minimized ones alone", () => {
    const m = setup([sized("a"), sized("b"), sized("c"), sized("d", { open: false }), sized("e")]);
    m.minimize("e");
    const closed = m.getSnapshot().windows.d;
    const minimized = m.getSnapshot().windows.e;
    m.activate("a");
    const order = m.getSnapshot().order.filter((id) => ["a", "b", "c"].includes(id));
    const states = vi.fn();
    m.subscribe(states);
    m.tile();
    const rects = tileRects(3, B);
    order.forEach((id, i) => {
      expect(m.getSnapshot().windows[id]).toMatchObject({ stage: "normal", rect: rects[i] });
      expect(m.getRect(id)).toEqual(rects[i]);
    });
    expect(m.getSnapshot().windows.d).toBe(closed);
    expect(m.getSnapshot().windows.e).toBe(minimized);
    expect(states).toHaveBeenCalledTimes(1);
  });

  it("applies the gap and turns maximized and snapped windows back into normal ones", () => {
    const m = setup([sized("a"), sized("b")]);
    m.maximize("a");
    m.snap("b", "left");
    m.tile(10);
    const rects = tileRects(2, B, 10);
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "normal",
      zone: null,
      restoreRect: null,
      rect: rects[0],
    });
    expect(m.getSnapshot().windows.b).toMatchObject({
      stage: "normal",
      zone: null,
      restoreRect: null,
      rect: rects[1],
    });
  });

  it("stays quiet when tiling again changes nothing, and survives a bad gap", () => {
    const m = setup([sized("a"), sized("b")]);
    m.tile();
    const before = m.getSnapshot();
    const states = vi.fn();
    m.subscribe(states);
    m.tile();
    m.tile(NaN);
    m.tile(-5);
    expect(m.getSnapshot()).toBe(before);
    expect(states).not.toHaveBeenCalled();
  });

  it("keeps the minimum size when the cells are smaller, and every window on the surface", () => {
    const m = createWindowManager();
    m.setBounds({ width: 300, height: 200 });
    for (const id of "abcdefghi") m.register(sized(id));
    m.tile();
    for (const id of "abcdefghi") {
      const rect = m.getSnapshot().windows[id]?.rect;
      expect(rect).toMatchObject({ width: 120, height: 80 });
      expect((rect?.x ?? -1) + (rect?.width ?? 0)).toBeLessThanOrEqual(300);
      expect((rect?.y ?? -1) + (rect?.height ?? 0)).toBeLessThanOrEqual(200);
      expect(rect?.x).toBeGreaterThanOrEqual(0);
    }
  });

  it("never writes a negative size for a gap wider than the surface", () => {
    const m = setup([sized("a"), sized("b")]);
    m.tile(900);
    for (const id of ["a", "b"]) {
      expect(m.getSnapshot().windows[id]?.rect).toMatchObject({ width: 120, height: 600 });
    }
  });

  it("keeps each window's maximum and aspect ratio inside its cell", () => {
    const m = setup([
      sized("a", { maxSize: { width: 200, height: 100 } }),
      sized("b", { aspectRatio: 2 }),
    ]);
    m.tile();
    expect(m.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(m.getSnapshot().windows.b?.rect).toEqual({ x: 400, y: 0, width: 400, height: 200 });
  });

  it("cascades open windows with their own sizes", () => {
    const m = setup([sized("a"), sized("b"), sized("c", { open: false })]);
    m.activate("a");
    const states = vi.fn();
    m.subscribe(states);
    m.cascade();
    const order = m.getSnapshot().order.filter((id) => id !== "c");
    order.forEach((id, i) => {
      const { x, y } = cascadePosition(i, { width: 300, height: 200 }, B, 32);
      expect(m.getSnapshot().windows[id]?.rect).toEqual({ x, y, width: 300, height: 200 });
    });
    expect(states).toHaveBeenCalledTimes(1);
  });

  it("cascades a maximized window at the size of its restore rectangle", () => {
    const m = setup([at("a"), at("b", RB)]);
    m.maximize("a");
    m.cascade();
    expect(m.getSnapshot().windows.a).toMatchObject({
      stage: "normal",
      restoreRect: null,
      rect: { width: 300, height: 200 },
    });
  });

  it("does nothing before the surface is measured", () => {
    const m = createWindowManager();
    m.register(sized("a"));
    const before = m.getSnapshot();
    m.tile();
    m.cascade();
    expect(m.getSnapshot()).toBe(before);
  });
});

describe("cycling", () => {
  const three = () => setup([at("a"), at("b"), at("c")]);

  it("walks the registration order forwards and wraps", () => {
    const m = three();
    expect(m.getSnapshot().activeId).toBe("c");
    m.activateNext();
    expect(m.getSnapshot().activeId).toBe("a");
    expect(m.getSnapshot().order.at(-1)).toBe("a");
    m.activateNext();
    expect(m.getSnapshot().activeId).toBe("b");
    m.activateNext();
    expect(m.getSnapshot().activeId).toBe("c");
  });

  it("walks backwards", () => {
    const m = three();
    m.activatePrevious();
    expect(m.getSnapshot().activeId).toBe("b");
    m.activatePrevious();
    expect(m.getSnapshot().activeId).toBe("a");
    m.activatePrevious();
    expect(m.getSnapshot().activeId).toBe("c");
  });

  it("skips closed and minimized windows", () => {
    const m = three();
    m.close("a");
    m.minimize("b");
    m.activate("c");
    m.activateNext();
    expect(m.getSnapshot().activeId).toBe("c");
    m.restore("b");
    m.minimize("c");
    m.activateNext();
    expect(m.getSnapshot().activeId).toBe("b");
  });

  it("does nothing without open windows or with a single active one", () => {
    const none = setup([at("a", R, { open: false })]);
    const before = none.getSnapshot();
    none.activateNext();
    none.activatePrevious();
    expect(none.getSnapshot()).toBe(before);

    const one = setup([at("a"), at("b", R, { open: false })]);
    const states = vi.fn();
    one.subscribe(states);
    one.activateNext();
    one.activatePrevious();
    expect(states).not.toHaveBeenCalled();
  });
});

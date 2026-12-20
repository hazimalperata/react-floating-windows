import { Profiler } from "react";
import { flushSync } from "react-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Window } from "../../src";
import type { WindowPartState } from "../../src/react/context";
import { initialPresence, nextPresence } from "../../src/react/window/presence";
import { Win, barOf, frameOf } from "./desk";
import { failOnConsoleError, flushFrame, renderDesktop } from "./helpers";

failOnConsoleError();

const sheets: HTMLStyleElement[] = [];
function sheet(css: string) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  sheets.push(style);
}
afterEach(() => {
  for (const style of sheets.splice(0)) style.remove();
});

const query = (id: string) => document.querySelector<HTMLElement>(`[data-window="${id}"]`);

const OUT = (ms: number, extra = "") =>
  `[data-window][data-ending-style] { animation: rfw-out ${ms}ms linear ${extra}; } @keyframes rfw-out { to { opacity: 0; } }`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function part(overrides: Partial<WindowPartState>): WindowPartState {
  return {
    id: "a",
    open: true,
    active: true,
    topmost: true,
    stage: "normal",
    zone: null,
    dragging: false,
    resizing: false,
    ...overrides,
  };
}

describe("exit", () => {
  describe("nextPresence", () => {
    const closed = part({ open: false, active: false, topmost: false });
    const open = part({});
    const P = nextPresence(initialPresence(open), true, true, open);

    test("a closed window that has not registered is its own presence", () => {
      const first = initialPresence(closed);
      expect(nextPresence(first, false, false, closed)).toBe(first);
    });

    test("an open window starts ready and shown", () => {
      expect(P).toMatchObject({ ready: true, shown: true, exit: null });
    });

    test("a minimize or a close of a shown window starts an exit", () => {
      const minimized = part({ stage: "minimized", active: false });
      const m = nextPresence(P, true, false, minimized);
      expect(m.exit).toBe("minimize");
      expect(m.last).toEqual(P.last);
      expect(nextPresence(P, true, false, part({ open: false })).exit).toBe("close");
      expect(nextPresence(P, true, true, P.last)).toBe(P);
    });

    test("an exit goes on as a close, ends when shown again, and ends when not ready", () => {
      const E = nextPresence(P, true, false, part({ stage: "minimized", active: false }));
      expect(nextPresence(E, true, false, part({ open: false, stage: "minimized" })).exit).toBe(
        "close",
      );
      expect(nextPresence(E, true, true, part({})).exit).toBeNull();
      expect(nextPresence(E, false, false, part({ open: false })).exit).toBeNull();
    });
  });

  test("a close waits for the frame's animation, inert and hidden from assistive technology", async () => {
    sheet(OUT(60));
    const { store } = await renderDesktop(
      <Win id="a">
        <button data-testid="inside">x</button>
      </Win>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    const inside = frame.querySelector<HTMLElement>('[data-testid="inside"]')!;
    const start = performance.now();
    flushSync(() => store.close("a"));
    expect(frame.isConnected).toBe(true);
    expect(frame.hasAttribute("data-ending-style")).toBe(true);
    expect(frame.dataset.exit).toBe("close");
    expect(getComputedStyle(frame).display).not.toBe("none");
    expect(frame.inert).toBe(true);
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    expect(frame.style.pointerEvents).toBe("none");
    expect(frame.hasAttribute("data-open")).toBe(true);
    inside.focus();
    expect(document.activeElement).not.toBe(inside);
    const box = frame.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    expect(hit === null || !frame.contains(hit)).toBe(true);
    await vi.waitFor(() => expect(query("a")).toBeNull());
    expect(performance.now() - start).toBeGreaterThanOrEqual(50);
  });

  test("an animated exit ends before the browser paints its last frame", async () => {
    sheet(OUT(60));
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.close("a"));
    await frame.getAnimations()[0]!.finished;
    // Microtasks only: no animation frame may pass between the end and the removal.
    for (let i = 0; i < 3; i++) await Promise.resolve();
    expect(query("a")).toBeNull();
  });

  test("a minimize waits for a transition the attribute starts, then hides the frame as today", async () => {
    sheet(
      "[data-window] { transition: opacity 60ms linear; } [data-window][data-ending-style] { opacity: 0; }",
    );
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    await flushFrame();
    expect(getComputedStyle(frame).opacity).toBe("1"); // a transition needs a style the browser has already computed
    flushSync(() => store.minimize("a"));
    expect(frame.dataset.exit).toBe("minimize");
    expect(frame.getAnimations()).toHaveLength(1);
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    expect(frame.dataset.stage).toBe("minimized");
    expect(frame.hasAttribute("data-ending-style")).toBe(false);
    expect(frame.inert).toBe(false);
    expect(frame.style.pointerEvents).toBe("auto");
  });

  test("a finished animation with a fill does not hold the frame", async () => {
    sheet(
      "[data-window][data-open] { animation: rfw-in 20ms both; } @keyframes rfw-in { from { opacity: 0; } }",
    );
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    await Promise.all(
      frameOf("a")
        .getAnimations()
        .map((a) => a.finished),
    );
    flushSync(() => store.close("a"));
    expect(query("a")).toBeNull();
  });

  test("an infinite animation on the frame and a finite one in its content do not hold it", async () => {
    sheet(
      "[data-window][data-ending-style] { animation: rfw-out 1s linear infinite; } .busy { animation: rfw-out 2s linear; } @keyframes rfw-out { to { opacity: 0; } }",
    );
    const { store } = await renderDesktop(
      <Win id="a">
        <div className="busy" />
      </Win>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    flushSync(() => store.close("a"));
    expect(query("a")).toBeNull();
  });

  test("a paused animation is ended by the safety timer", async () => {
    sheet(OUT(80, "paused"));
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const start = performance.now();
    flushSync(() => store.close("a"));
    expect(frameOf("a").hasAttribute("data-ending-style")).toBe(true);
    await vi.waitFor(() => expect(query("a")).toBeNull());
    expect(performance.now() - start).toBeGreaterThanOrEqual(120);
  });

  test("reopening during an exit keeps the frame and its content, and focus enters", async () => {
    sheet(OUT(2000));
    const { store } = await renderDesktop(
      <Win id="a">
        <input data-testid="field" />
      </Win>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    const field = frame.querySelector("input")!;
    field.value = "draft";
    // A controlled-less input keeps its DOM value; the same element must survive.
    flushSync(() => store.close("a"));
    flushSync(() => store.open("a"));
    expect(frameOf("a")).toBe(frame);
    expect(frame.hasAttribute("data-ending-style")).toBe(false);
    expect(frame.hasAttribute("aria-hidden")).toBe(false);
    expect(frame.inert).toBe(false);
    expect(frame.querySelector("input")).toBe(field);
    expect(field.value).toBe("draft");
    await vi.waitFor(() => expect(document.activeElement).toBe(frame));

    flushSync(() => store.minimize("a"));
    expect(frame.dataset.exit).toBe("minimize");
    flushSync(() => store.restore("a"));
    expect(frameOf("a")).toBe(frame);
    expect(frame.hasAttribute("data-ending-style")).toBe(false);
    expect(frame.inert).toBe(false);
    expect(frame.dataset.stage).toBe("normal");
  });

  test("a close during a minimize exit carries on as a close", async () => {
    sheet(OUT(2000));
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    flushSync(() => store.minimize("a"));
    flushSync(() => store.close("a"));
    expect(frameOf("a").dataset.exit).toBe("close");
    expect(frameOf("a").isConnected).toBe(true);
  });

  test("a window minimized from maximized shows its old stage and rectangle while it exits", async () => {
    sheet(OUT(2000));
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    store.maximize("a");
    await vi.waitFor(() => expect(frameOf("a").dataset.stage).toBe("maximized"));
    flushSync(() => store.minimize("a"));
    const frame = frameOf("a");
    expect(frame.dataset.stage).toBe("maximized");
    expect(barOf("a").dataset.stage).toBe("maximized");
    expect(frame.hasAttribute("data-active")).toBe(true);
    expect(frame.style.getPropertyValue("--window-width")).toBe("800px");
  });

  test("the rectangle is not written while the window is not shown, and is written when it shows again", async () => {
    sheet(OUT(300));
    const { store } = await renderDesktop(<Win id="a" keepMounted />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.close("a"));
    store.moveTo("a", { x: 300, y: 250 });
    expect(frame.style.getPropertyValue("--window-x")).toBe("100px");
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    expect(frame.isConnected).toBe(true);
    expect(frame.hasAttribute("data-open")).toBe(false);
    store.open("a");
    await vi.waitFor(() => expect(frame.style.getPropertyValue("--window-x")).toBe("300px"));
  });

  test("hideWhenMinimized={false} never exits a minimize, and its close exits", async () => {
    sheet(OUT(2000));
    const { store } = await renderDesktop(
      <Window.Root id="a" title="A" defaultOpen>
        <Window.Frame hideWhenMinimized={false} />
      </Window.Root>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    flushSync(() => store.minimize("a"));
    expect(frameOf("a").hasAttribute("data-ending-style")).toBe(false);
    expect(frameOf("a").dataset.stage).toBe("minimized");
    flushSync(() => store.close("a"));
    expect(frameOf("a").dataset.exit).toBe("close");
  });

  test("unmounting the window root, or the manager, during an exit throws nothing", async () => {
    sheet(OUT(80, "paused"));
    const first = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    flushSync(() => first.store.close("a"));
    await first.rerender(<></>);
    expect(query("a")).toBeNull();
    await sleep(200);
    await first.screen.unmount();

    const second = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    flushSync(() => second.store.close("a"));
    await second.screen.unmount();
    expect(query("a")).toBeNull();
    await sleep(200);
  });

  test("no commit happens while a frame exits", async () => {
    sheet(OUT(300));
    let commits = 0;
    const { store } = await renderDesktop(
      <Profiler id="p" onRender={() => void commits++}>
        <Win id="a" />
      </Profiler>,
      { strict: false },
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    flushSync(() => store.close("a"));
    const during = commits;
    for (let i = 0; i < 5; i++) await flushFrame();
    expect(commits).toBe(during);
    await vi.waitFor(() => expect(query("a")).toBeNull());
    expect(commits).toBeGreaterThan(during);
  });
});

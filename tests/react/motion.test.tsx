import { Profiler } from "react";
import { flushSync } from "react-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Window, WindowManager, createWindowManager } from "../../src";
import type { WindowPartState } from "../../src/react/context";
import { initialPresence, nextPresence } from "../../src/react/window/presence";
import { Win, barOf, boxIn, frameOf } from "./desk";
import { failOnConsoleError, flushFrame, renderApp, renderDesktop } from "./helpers";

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
    expect(frame.hasAttribute("data-starting-style")).toBe(false);
    expect(frame.hasAttribute("aria-hidden")).toBe(false);
    expect(frame.inert).toBe(false);
    expect(frame.querySelector("input")).toBe(field);
    expect(field.value).toBe("draft");
    await vi.waitFor(() => expect(document.activeElement).toBe(frame));
    for (let i = 0; i < 2; i++) await flushFrame();
    expect(frame.hasAttribute("data-starting-style")).toBe(false);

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

  test("a consumer's inert survives a minimize exit and a reopen during an exit", async () => {
    sheet(OUT(40));
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    frame.inert = true; // an app-level modal makes the frames inert
    flushSync(() => store.minimize("a"));
    expect(frame.inert).toBe(true);
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    expect(frame.inert).toBe(true);

    frame.inert = false;
    flushSync(() => store.restore("a"));
    frame.inert = true;
    sheet(OUT(2000));
    flushSync(() => store.minimize("a"));
    flushSync(() => store.restore("a"));
    expect(frame.hasAttribute("data-ending-style")).toBe(false);
    expect(frame.inert).toBe(true);
  });

  test("the wait counts an animation's playbackRate", async () => {
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    // A script animation at a fifth of the speed lasts 300 ms of the clock.
    const slow = frame.animate({ opacity: [1, 0] }, { duration: 60, fill: "both" });
    slow.playbackRate = 0.2;
    const start = performance.now();
    flushSync(() => store.close("a"));
    expect(frame.isConnected).toBe(true);
    await vi.waitFor(() => expect(query("a")).toBeNull(), { timeout: 2000 });
    expect(performance.now() - start).toBeGreaterThanOrEqual(250);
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

describe("entry", () => {
  describe("nextPresence", () => {
    const open = part({});
    const P = nextPresence(initialPresence(open), true, true, open);
    const afterClose = {
      ...nextPresence(P, true, false, part({ open: false })),
      exit: null,
    };
    const afterMinimize = {
      ...nextPresence(P, true, false, part({ stage: "minimized", active: false })),
      exit: null,
    };

    test("a window shown again enters as an open or as a restore", () => {
      expect(nextPresence(afterClose, true, true, part({})).enter).toBe("open");
      expect(nextPresence(afterMinimize, true, true, part({})).enter).toBe("restore");
    });

    test("an interrupted exit has nothing to enter from", () => {
      const E = nextPresence(P, true, false, part({ stage: "minimized", active: false }));
      expect(nextPresence(E, true, true, part({})).enter).toBeNull();
    });

    test("an entering presence keeps its enter until it is shown no more", () => {
      const entering = nextPresence(afterClose, true, true, part({}));
      expect(nextPresence(entering, true, true, part({ active: false })).enter).toBe("open");
      const leaving = nextPresence(entering, true, false, part({ open: false }));
      expect(leaving).toMatchObject({ enter: null, exit: "close" });
    });

    test("first sight has no enter", () => {
      expect(P.enter).toBeNull();
      expect(initialPresence(open).enter).toBeNull();
    });
  });

  test("opening a window while mounted marks its first frame", async () => {
    const { store } = await renderDesktop(<Win id="a" defaultOpen={false} />);
    flushSync(() => store.open("a"));
    const frame = frameOf("a");
    expect(frame.hasAttribute("data-starting-style")).toBe(true);
    expect(frame.dataset.enter).toBe("open");
    await vi.waitFor(() => {
      expect(frame.hasAttribute("data-starting-style")).toBe(false);
      expect(frame.hasAttribute("data-enter")).toBe(false);
    });
  });

  test("a transition from the starting style runs", async () => {
    sheet(
      "[data-window] { transition: opacity 1s linear; } [data-window][data-starting-style] { opacity: 0; }",
    );
    const { store } = await renderDesktop(<Win id="a" defaultOpen={false} />);
    flushSync(() => store.open("a"));
    const frame = frameOf("a");
    await vi.waitFor(() => expect(frame.hasAttribute("data-starting-style")).toBe(false));
    const transition = frame.getAnimations().find((a) => a instanceof CSSTransition);
    expect(transition?.transitionProperty).toBe("opacity");
    expect(Number(getComputedStyle(frame).opacity)).toBeLessThan(1);
  });

  test("restoring gives data-enter restore", async () => {
    const { store } = await renderDesktop(<Win id="a" />);
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    flushSync(() => store.restore("a"));
    expect(frame.hasAttribute("data-starting-style")).toBe(true);
    expect(frame.dataset.enter).toBe("restore");
    await vi.waitFor(() => expect(frame.hasAttribute("data-starting-style")).toBe(false));
  });

  test("no starting style at first mount, nor for a window that registers open later", async () => {
    const attribute = "data-starting-style";
    const observer = new MutationObserver(() => undefined);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [attribute],
    });
    const seen = () =>
      observer
        .takeRecords()
        .some(
          (record) =>
            record.type === "attributes" ||
            Array.from(record.addedNodes).some(
              (node) =>
                node instanceof Element &&
                (node.hasAttribute(attribute) || node.querySelector(`[${attribute}]`) !== null),
            ),
        );
    try {
      const { rerender } = await renderDesktop(<Win id="a" />);
      for (let i = 0; i < 3; i++) await flushFrame();
      await rerender(
        <>
          <Win id="a" />
          <Win id="b" />
        </>,
      );
      for (let i = 0; i < 3; i++) await flushFrame();
      expect(query("b")).not.toBeNull();
      expect(seen()).toBe(false);
    } finally {
      observer.disconnect();
    }
  });

  test("a frame that is not placed keeps its starting style until it is placed", async () => {
    const { store, boundary } = await renderDesktop(<Win id="a" defaultOpen={false} />, {
      size: { width: 0, height: 0 },
    });
    flushSync(() => store.open("a"));
    const frame = frameOf("a");
    expect(frame.hasAttribute("data-starting-style")).toBe(true);
    expect(getComputedStyle(frame).visibility).toBe("hidden");
    for (let i = 0; i < 3; i++) await flushFrame();
    expect(frame.hasAttribute("data-starting-style")).toBe(true);
    boundary().style.width = "800px";
    boundary().style.height = "600px";
    await vi.waitFor(() => {
      expect(frame.hasAttribute("data-starting-style")).toBe(false);
      expect(getComputedStyle(frame).visibility).toBe("visible");
    });
  });

  test("an entry costs two commits and none per frame", async () => {
    let commits = 0;
    const { store } = await renderDesktop(
      <Profiler id="p" onRender={() => void commits++}>
        <Win id="a" defaultOpen={false} />
      </Profiler>,
      { strict: false },
    );
    flushSync(() => store.open("a"));
    const frame = frameOf("a");
    await vi.waitFor(() => expect(frame.hasAttribute("data-starting-style")).toBe(false));
    const after = commits;
    for (let i = 0; i < 5; i++) await flushFrame();
    expect(commits).toBe(after);
  });

  test("a close right after an open drops the starting style", async () => {
    sheet(OUT(2000));
    const { store } = await renderDesktop(<Win id="a" defaultOpen={false} />);
    flushSync(() => store.open("a"));
    flushSync(() => store.close("a"));
    const frame = frameOf("a");
    expect(frame.hasAttribute("data-ending-style")).toBe(true);
    expect(frame.hasAttribute("data-starting-style")).toBe(false);
  });

  // The entry ends in an animation frame callback. This one was asked for later, so it runs right
  // after it in the same frame, before anything React may have put off to a later task.
  test.each(["close", "minimize"] as const)(
    "a %s in the frame that ends the entry still ends",
    async (action) => {
      const { store } = await renderDesktop(<Win id="a" defaultOpen={false} />);
      flushSync(() => store.open("a"));
      const frame = frameOf("a");
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          store[action]("a");
          resolve();
        });
      });
      await vi.waitFor(() => {
        if (action === "close") expect(query("a")).toBeNull();
        else expect(getComputedStyle(frame).display).toBe("none");
      });
    },
  );
});

describe("minimize target", () => {
  const TARGET =
    '[data-window][data-exit="minimize"], [data-window][data-enter="restore"] { transform-origin: 0 0; translate: var(--window-target-x) var(--window-target-y); scale: var(--window-target-scale-x) var(--window-target-scale-y); }';
  const dock = (
    <Window.Trigger
      windowId="a"
      minimizeTarget
      data-testid="dock"
      style={{ width: 60, height: 24 }}
    >
      A
    </Window.Trigger>
  );
  const dockBox = () =>
    document.querySelector<HTMLElement>('[data-testid="dock"]')!.getBoundingClientRect();
  const variable = (frame: HTMLElement, name: string) =>
    parseFloat(frame.style.getPropertyValue(`--window-target-${name}`));
  const near = (a: DOMRect, b: DOMRect) => {
    for (const key of ["left", "top", "width", "height"] as const) {
      expect(Math.abs(a[key] - b[key])).toBeLessThanOrEqual(1);
    }
  };

  test("a minimize lands the frame on its target, and the variables go when the exit ends", async () => {
    sheet(TARGET);
    sheet(OUT(300));
    const { store, boundary } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    const d = dockBox();
    const s = boundary().getBoundingClientRect();
    expect(variable(frame, "scale-x")).toBeCloseTo(d.width / 300, 3);
    expect(variable(frame, "scale-y")).toBeCloseTo(d.height / 200, 3);
    expect(variable(frame, "x")).toBeCloseTo(d.left - s.left - (d.width / 300) * 100, 3);
    expect(variable(frame, "y")).toBeCloseTo(d.top - s.top - (d.height / 200) * 100, 3);
    near(frame.getBoundingClientRect(), d);
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    expect(frame.style.getPropertyValue("--window-target-x")).toBe("");
  });

  test("a restore comes out of the target", async () => {
    sheet(TARGET);
    const { store, boundary } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    flushSync(() => store.restore("a"));
    expect(frame.dataset.enter).toBe("restore");
    near(frame.getBoundingClientRect(), dockBox());
    await vi.waitFor(() => expect(frame.hasAttribute("data-starting-style")).toBe(false));
    expect(frame.style.getPropertyValue("--window-target-x")).toBe("");
    expect(frame.style.getPropertyValue("--window-target-scale-y")).toBe("");
    expect(boxIn(boundary(), frame)).toEqual({ x: 100, y: 100, width: 300, height: 200 });
  });

  test("a restore grows out of its target also when translate and scale transition", async () => {
    sheet(TARGET);
    sheet("[data-window] { transition: translate 300ms linear, scale 300ms linear; }");
    const { store } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    flushSync(() => store.restore("a"));
    expect(frame.dataset.enter).toBe("restore");
    near(frame.getBoundingClientRect(), dockBox());
  });

  test("a minimize transition runs from the resting place to the target", async () => {
    sheet(TARGET);
    sheet("[data-window] { transition: translate 300ms linear, scale 300ms linear; }");
    const { store } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    await flushFrame();
    flushSync(() => store.minimize("a"));
    const running = frame.getAnimations().filter((a) => a instanceof CSSTransition);
    expect(running.length).toBeGreaterThan(0);
    for (const a of running) {
      a.pause();
      a.currentTime = 299.99;
    }
    near(frame.getBoundingClientRect(), dockBox());
  });

  test("on a scaled surface the frame still lands on its target", async () => {
    sheet(TARGET);
    sheet(OUT(300));
    const store = createWindowManager();
    await renderApp(
      <WindowManager.Root manager={store}>
        <div style={{ transform: "scale(0.5)", transformOrigin: "0 0" }}>
          <WindowManager.Boundary data-testid="boundary" style={{ width: 800, height: 600 }} />
        </div>
        {dock}
        <Win id="a" />
      </WindowManager.Root>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    const d = dockBox();
    near(frame.getBoundingClientRect(), d);
    expect(variable(frame, "scale-x")).toBeCloseTo(d.width / 0.5 / 300, 3);
  });

  test("the trigger mounted last wins, and a hidden or unmounted one is skipped", async () => {
    sheet(TARGET);
    sheet(OUT(300));
    const box = (testid: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)!.getBoundingClientRect();
    const trigger = (testid: string, style: React.CSSProperties) => (
      <Window.Trigger
        windowId="a"
        minimizeTarget
        data-testid={testid}
        style={{ width: 60, height: 24, ...style }}
      >
        {testid}
      </Window.Trigger>
    );
    const tree = (second: boolean, secondStyle: React.CSSProperties, firstStyle = {}) => (
      <>
        {trigger("first", firstStyle)}
        {second ? trigger("second", secondStyle) : null}
        <Win id="a" />
      </>
    );
    const { store, rerender } = await renderDesktop(tree(true, { marginLeft: 100 }));
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    const settle = async () => {
      await vi.waitFor(() => expect(frame.hasAttribute("data-starting-style")).toBe(false));
    };
    flushSync(() => store.minimize("a"));
    near(frame.getBoundingClientRect(), box("second"));
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    flushSync(() => store.restore("a"));
    await settle();

    await rerender(tree(true, { display: "none" }));
    flushSync(() => store.minimize("a"));
    near(frame.getBoundingClientRect(), box("first"));
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    flushSync(() => store.restore("a"));
    await settle();

    await rerender(tree(false, {}, { display: "none" }));
    flushSync(() => store.minimize("a"));
    expect(frame.style.getPropertyValue("--window-target-x")).toBe("");
  });

  test("a minimize before a restore's entry has ended keeps the target it was given", async () => {
    sheet(TARGET);
    sheet(OUT(40));
    const { store } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
    flushSync(() => store.restore("a"));
    expect(frame.dataset.enter).toBe("restore");
    // The entry is still pending: its animation frame has not run.
    flushSync(() => store.minimize("a"));
    expect(frame.dataset.exit).toBe("minimize");
    expect(variable(frame, "scale-x")).toBeCloseTo(dockBox().width / 300, 3);
    near(frame.getBoundingClientRect(), dockBox());
  });

  test("a minimize and a restore in one task leave no target on the shown frame", async () => {
    sheet(TARGET);
    const { store } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    store.minimize("a");
    store.restore("a");
    for (let i = 0; i < 3; i++) await flushFrame();
    expect(frame.dataset.stage).toBe("normal");
    expect(frame.hasAttribute("data-exit")).toBe(false);
    expect(frame.style.getPropertyValue("--window-target-x")).toBe("");
    expect(frame.style.getPropertyValue("--window-target-scale-x")).toBe("");
  });

  test("a close during a minimize exit drops the target variables", async () => {
    sheet(TARGET);
    sheet(OUT(2000));
    const { store } = await renderDesktop(
      <>
        {dock}
        <Win id="a" />
      </>,
    );
    await vi.waitFor(() => expect(query("a")).not.toBeNull());
    const frame = frameOf("a");
    flushSync(() => store.minimize("a"));
    expect(frame.style.getPropertyValue("--window-target-x")).not.toBe("");
    flushSync(() => store.close("a"));
    expect(frame.dataset.exit).toBe("close");
    expect(frame.style.getPropertyValue("--window-target-x")).toBe("");
  });
});

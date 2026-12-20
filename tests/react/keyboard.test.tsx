import { useEffect, useState, type ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { describe, expect, test, vi } from "vitest";
import { Window, WindowManager, createWindowManager, useWindowManager } from "../../src";
import { failOnConsoleError, flushFrame, pointer, renderApp, renderDesktop } from "./helpers";

failOnConsoleError();

const frameOf = (id = "a") => {
  const frame = document.querySelector<HTMLElement>(`[data-window="${id}"]`);
  if (frame === null) throw new Error(`no frame ${id}`);
  return frame;
};
const byId = (testId: string) => {
  const node = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (node === null) throw new Error(`no element ${testId}`);
  return node;
};
const bar = (id = "a") => byId(`bar-${id}`);
const live = () => document.querySelector<HTMLElement>('[role="status"]');
const announced = () => live()?.textContent ?? "";

type DeskProps = {
  id?: string;
  x?: number;
  y?: number;
  keyboardStep?: number;
  trigger?: boolean;
  inner?: ReactNode;
  /** A plain button in the window's body. */
  tool?: boolean;
  /** Whether the window is open at mount (`defaultOpen`). A controlled `open` goes in the props. */
  startOpen?: boolean;
} & Partial<React.ComponentProps<typeof Window.Root>>;

/** A window at 100, 100, 300 x 200 by default, with a title bar, a close button and a trigger. */
function Desk({
  id = "a",
  x = 100,
  y = 100,
  keyboardStep,
  trigger = false,
  inner,
  tool = false,
  startOpen = true,
  ...props
}: DeskProps) {
  return (
    <Window.Root
      id={id}
      defaultOpen={startOpen}
      defaultPosition={{ x, y }}
      defaultSize={{ width: 300, height: 200 }}
      {...props}
    >
      {trigger ? <Window.Trigger data-testid={`open-${id}`}>Open {id}</Window.Trigger> : null}
      <Window.Frame>
        <Window.TitleBar data-testid={`bar-${id}`} keyboardStep={keyboardStep}>
          <Window.Title>{id}</Window.Title>
          {inner}
          <Window.Close data-testid={`close-${id}`} />
        </Window.TitleBar>
        <input data-testid={`field-${id}`} aria-label={`Field ${id}`} />
        {tool ? (
          <button data-testid={`tool-${id}`} type="button">
            Tool {id}
          </button>
        ) : null}
      </Window.Frame>
    </Window.Root>
  );
}

const rectOf = (store: ReturnType<typeof createWindowManager>, id = "a") => {
  const rect = store.getSnapshot().windows[id]?.rect;
  if (rect === undefined) throw new Error(`no window ${id}`);
  return rect;
};

/** Every element that received focus, in order, seen in the capture phase. */
function logFocus() {
  const log: Element[] = [];
  const on = (event: FocusEvent) => {
    if (event.target instanceof Element) log.push(event.target);
  };
  document.addEventListener("focusin", on, true);
  return { log, stop: () => document.removeEventListener("focusin", on, true) };
}

const keydown = (target: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

describe("title bar keys", () => {
  test("the title bar is reachable with Tab", async () => {
    await renderDesktop(<Desk />);
    await userEvent.tab();
    expect(document.activeElement).toBe(bar());
  });

  test("ArrowRight moves by 16 and ArrowUp by 16", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 116, y: 100 });
    await userEvent.keyboard("{ArrowUp}");
    expect(rectOf(store)).toMatchObject({ x: 116, y: 84 });
    await userEvent.keyboard("{ArrowLeft}{ArrowDown}");
    expect(rectOf(store)).toMatchObject({ x: 100, y: 100 });
  });

  test("keyboardStep sets the step", async () => {
    const { store } = await renderDesktop(<Desk keyboardStep={10} />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 110 });
  });

  /** A root that makes its own store, so that its `snap` prop is the manager's grid. */
  async function withRootGrid(window: ReactNode) {
    const captured: { store?: ReturnType<typeof createWindowManager> } = {};
    function Capture() {
      const store = useWindowManager();
      useEffect(() => {
        captured.store = store;
      }, [store]);
      return null;
    }
    await renderApp(
      <WindowManager.Root snap={{ grid: 20 }}>
        <WindowManager.Boundary style={{ width: 800, height: 600 }} />
        <Capture />
        {window}
      </WindowManager.Root>,
    );
    await vi.waitFor(() => expect(captured.store).toBeDefined());
    return captured.store!;
  }

  test("the manager's snap grid is the default step", async () => {
    const store = await withRootGrid(<Desk />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 120 });
  });

  test("keyboardStep wins over the grid", async () => {
    const store = await withRootGrid(<Desk keyboardStep={10} />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 110 });
  });

  test("the window's own snap grid is the default step", async () => {
    const store = await withRootGrid(<Desk snap={{ grid: 25 }} />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 125 });
  });

  test("a window with snap turned off uses 16 even when the manager has a grid", async () => {
    const store = await withRootGrid(<Desk snap={false} />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 116 });
  });

  test("Shift+Arrow resizes from the bottom right and leaves the position alone", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(rectOf(store)).toEqual({ x: 100, y: 100, width: 316, height: 200 });
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    expect(rectOf(store)).toEqual({ x: 100, y: 100, width: 316, height: 184 });
    await userEvent.keyboard("{Shift>}{ArrowLeft}{ArrowDown}{/Shift}");
    expect(rectOf(store)).toEqual({ x: 100, y: 100, width: 300, height: 200 });
  });

  test("Enter on the title bar maximizes, and again restores", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    await userEvent.keyboard("{Enter}");
    expect(store.getSnapshot().windows.a?.stage).toBe("maximized");
    await userEvent.keyboard("{Enter}");
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
    expect(rectOf(store)).toMatchObject({ x: 100, y: 100, width: 300, height: 200 });
  });

  test("Enter on a snapped window maximizes it", async () => {
    const { store } = await renderDesktop(<Desk />);
    store.snap("a", "left");
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("snapped"));
    bar().focus();
    await userEvent.keyboard("{Enter}");
    expect(store.getSnapshot().windows.a?.stage).toBe("maximized");
  });

  test("arrow keys do nothing to a maximized window", async () => {
    const { store } = await renderDesktop(<Desk />);
    store.maximize("a");
    bar().focus();
    const before = rectOf(store);
    await userEvent.keyboard("{ArrowRight}{Shift>}{ArrowDown}{/Shift}");
    expect(store.getSnapshot().windows.a?.stage).toBe("maximized");
    expect(rectOf(store)).toEqual(before);
  });

  test("Enter with any modifier held is not the maximize key", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    for (const init of [
      { shiftKey: true },
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
    ]) {
      const event = keydown(bar(), { key: "Enter", ...init });
      expect(event.defaultPrevented, JSON.stringify(init)).toBe(false);
    }
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
  });

  test("a double click right after a drag does not toggle maximize", async () => {
    const { store, boundary } = await renderDesktop(<Desk />);
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 190, y: 150 });
    await flushFrame();
    p.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    bar().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
    // Once the quiet period is over the same double click works.
    await expect
      .poll(() => {
        bar().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
        return store.getSnapshot().windows.a?.stage;
      })
      .toBe("maximized");
  });

  test("Enter on a button inside the title bar only activates that button", async () => {
    const onClick = vi.fn();
    const { store } = await renderDesktop(
      <Desk
        inner={
          <button data-testid="inner" onClick={onClick}>
            Tool
          </button>
        }
      />,
    );
    byId("inner").focus();
    await userEvent.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store).x).toBe(100);
  });

  test("a double click on the title bar toggles maximize; on a button inside it does not", async () => {
    const { store } = await renderDesktop(
      <Desk
        inner={
          <button data-testid="inner" type="button">
            Tool
          </button>
        }
      />,
    );
    await userEvent.dblClick(byId("inner"));
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
    await userEvent.dblClick(bar());
    expect(store.getSnapshot().windows.a?.stage).toBe("maximized");
    await userEvent.dblClick(bar());
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
  });

  test("arrow keys in an input inside the title bar move the caret, not the window", async () => {
    const { store } = await renderDesktop(<Desk inner={<input data-testid="search" />} />);
    const input = byId("search") as HTMLInputElement;
    await userEvent.click(input);
    await userEvent.keyboard("abc{ArrowLeft}{ArrowLeft}");
    expect(input.selectionStart).toBe(1);
    expect(rectOf(store).x).toBe(100);
  });

  test("a handled key is prevented, other keys are not", async () => {
    await renderDesktop(<Desk />);
    bar().focus();
    const arrow = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
      cancelable: true,
    });
    bar().dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(true);
    for (const key of ["Home", "End", "PageUp", "PageDown", " "]) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      bar().dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(false);
    }
    const withAlt = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    bar().dispatchEvent(withAlt);
    expect(withAlt.defaultPrevented).toBe(false);
  });

  test("a consumer onKeyDown that prevents the default stops the library", async () => {
    const { store } = await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar-a" onKeyDown={(event) => event.preventDefault()} />
        </Window.Frame>
      </Window.Root>,
    );
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store).x).toBe(100);
  });

  test("a consumer tabIndex wins", async () => {
    await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame>
          <Window.TitleBar data-testid="bar-a" tabIndex={-1} />
        </Window.Frame>
      </Window.Root>,
    );
    expect(bar().getAttribute("tabindex")).toBe("-1");
  });

  test("a drag handle takes no keyboard", async () => {
    await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame>
          <Window.DragHandle data-testid="handle" />
        </Window.Frame>
      </Window.Root>,
    );
    expect(byId("handle").hasAttribute("tabindex")).toBe(false);
  });
});

describe("announcements", () => {
  test("a keyboard move is announced, and so is a resize", async () => {
    await renderDesktop(<Desk />);
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(announced, { timeout: 3000 }).toBe("Moved to 116, 100");
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await expect.poll(announced, { timeout: 3000 }).toBe("Resized to 316 by 200");
  });

  test("a burst of keys is announced once, with the last position", async () => {
    await renderDesktop(<Desk />);
    bar().focus();
    const seen: string[] = [];
    const node = live();
    const observer = new MutationObserver(() => seen.push(node?.textContent ?? ""));
    if (node !== null)
      observer.observe(node, { childList: true, characterData: true, subtree: true });
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await expect.poll(announced, { timeout: 3000 }).toBe("Moved to 148, 100");
    observer.disconnect();
    expect(seen.filter((text) => text !== "")).toEqual(["Moved to 148, 100"]);
  });

  test("the same message twice is announced twice: the text is cleared in between", async () => {
    await renderDesktop(<Desk />, { root: { labels: { moved: () => "Moved" } } });
    bar().focus();
    const node = live();
    const seen: string[] = [];
    const observer = new MutationObserver(() => seen.push(node?.textContent ?? ""));
    if (node !== null) {
      observer.observe(node, { childList: true, characterData: true, subtree: true });
    }
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(() => seen.length, { timeout: 3000 }).toBeGreaterThan(0);
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(() => seen.length, { timeout: 3000 }).toBe(3);
    observer.disconnect();
    // The first clear changes nothing (the region was empty), so it leaves no record.
    expect(seen).toEqual(["Moved", "", "Moved"]);
  });

  test("labels.moved and labels.resized replace the English text", async () => {
    await renderDesktop(<Desk />, {
      root: { labels: { moved: () => "Taşındı", resized: () => "Boyut değişti" } },
    });
    bar().focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(announced, { timeout: 3000 }).toBe("Taşındı");
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await expect.poll(announced, { timeout: 3000 }).toBe("Boyut değişti");
  });

  test("a pointer move or a tile is not announced", async () => {
    const { store } = await renderDesktop(<Desk />);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const before = vi.getTimerCount();
      store.moveBy("a", { x: 5, y: 5 });
      store.tile();
      expect(vi.getTimerCount()).toBe(before);
      vi.advanceTimersByTime(1000);
      expect(announced()).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  test("an announcement is cleared after 5 seconds", async () => {
    await renderDesktop(<Desk />);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      keydown(bar(), { key: "ArrowRight" });
      vi.advanceTimersByTime(500);
      expect(announced()).toBe("Moved to 116, 100");
      vi.advanceTimersByTime(4000);
      expect(announced()).toBe("Moved to 116, 100");
      vi.advanceTimersByTime(1100);
      expect(announced()).toBe("");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test("the live region is polite and atomic, and the help text is the label", async () => {
    await renderDesktop(<Desk />, { root: { labels: { titleBarHelp: "Pijamalı hasta" } } });
    const region = live();
    expect(region?.getAttribute("aria-live")).toBe("polite");
    expect(region?.getAttribute("aria-atomic")).toBe("true");
    const describedBy = bar().getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy ?? "")?.textContent).toBe("Pijamalı hasta");
  });

  test("the default help text is the English label", async () => {
    await renderDesktop(<Desk />);
    const describedBy = bar().getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(describedBy)?.textContent).toBe(
      "Use the arrow keys to move the window. Hold Shift to resize it.",
    );
  });

  test("the timers stop when the manager unmounts", async () => {
    const { screen } = await renderDesktop(<Desk />);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const baseline = vi.getTimerCount();
      keydown(bar(), { key: "ArrowRight" });
      expect(vi.getTimerCount()).toBe(baseline + 1);
      await screen.unmount();
      // A timer that survived the unmount would still be counted here, and would run below.
      expect(vi.getTimerCount()).toBe(baseline);
      vi.advanceTimersByTime(10_000);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a function label is the consumer's already in the first commit", async () => {
    await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Snap data-testid="snap" zone="left" />
      </Window.Root>,
      { root: { labels: { snap: (zone) => `Anclar ${zone}` } } },
    );
    expect(byId("snap").getAttribute("aria-label")).toBe("Anclar left");
  });
});

describe("window cycling and Escape", () => {
  const two = (rootProps = {}) =>
    renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
      { root: rootProps },
    );

  test("F6 moves focus into the next window and makes it active; Shift+F6 goes back", async () => {
    const { store } = await two();
    bar("a").focus();
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    await userEvent.keyboard("{F6}");
    await vi.waitFor(() => expect(frameOf("b").contains(document.activeElement)).toBe(true));
    expect(store.getSnapshot().activeId).toBe("b");
    await userEvent.keyboard("{Shift>}{F6}{/Shift}");
    await vi.waitFor(() => expect(frameOf("a").contains(document.activeElement)).toBe(true));
    expect(store.getSnapshot().activeId).toBe("a");
  });

  // The unbound F6 below is dispatched, not typed: Firefox takes a real F6 for its own chrome
  // and moves focus out of the page.
  const press = (target: Element, init: KeyboardEventInit) => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  };

  test("F6 with Ctrl held is not the cycle key", async () => {
    const { store } = await two();
    bar("a").focus();
    const event = press(bar("a"), { key: "F6", ctrlKey: true });
    expect(event.defaultPrevented).toBe(false);
    expect(store.getSnapshot().activeId).toBe("a");
  });

  test("with one open window F6 does nothing but is still prevented", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    const event = new KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true });
    bar().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(store.getSnapshot().activeId).toBe("a");
  });

  test("cycleKey={false} turns it off", async () => {
    const { store } = await two({ cycleKey: false });
    bar("a").focus();
    await userEvent.keyboard("{F6}");
    expect(store.getSnapshot().activeId).toBe("a");
  });

  test('cycleKey="F8" rebinds it', async () => {
    const { store } = await two({ cycleKey: "F8" });
    bar("a").focus();
    const unbound = press(bar("a"), { key: "F6" });
    expect(unbound.defaultPrevented).toBe(false);
    expect(store.getSnapshot().activeId).toBe("a");
    await userEvent.keyboard("{F8}");
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("b"));
  });

  test("a key from a nested manager's frame is not handled by the outer frame as well", async () => {
    const inner = createWindowManager();
    const { store } = await renderDesktop(
      <Desk
        id="a"
        closeOnEscape
        inner={
          <WindowManager.Root manager={inner} cycleKey="F8">
            <WindowManager.Boundary style={{ width: 100, height: 100 }} />
            <Window.Root id="n" defaultOpen defaultSize={{ width: 50, height: 50 }}>
              <Window.Frame>
                <Window.TitleBar data-testid="bar-n" />
              </Window.Frame>
            </Window.Root>
          </WindowManager.Root>
        }
      />,
    );
    // The nested frame is `data-window="n"`; Escape there must not close "a".
    await vi.waitFor(() => expect(document.querySelector('[data-window="n"]')).not.toBeNull());
    bar("n").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(store.getSnapshot().windows.a?.open).toBe(true);
  });

  test("Escape closes a window with closeOnEscape, and only then", async () => {
    const { store } = await renderDesktop(<Desk closeOnEscape />);
    bar().focus();
    await userEvent.keyboard("{Escape}");
    expect(store.getSnapshot().windows.a?.open).toBe(false);
  });

  test("Escape does nothing without closeOnEscape", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    await userEvent.keyboard("{Escape}");
    expect(store.getSnapshot().windows.a?.open).toBe(true);
  });

  test("Escape that something inside already handled does not close the window", async () => {
    const { store } = await renderDesktop(
      <Desk
        closeOnEscape
        inner={
          <input
            data-testid="menu"
            onKeyDown={(event) => {
              if (event.key === "Escape") event.preventDefault();
            }}
          />
        }
      />,
    );
    byId("menu").focus();
    await userEvent.keyboard("{Escape}");
    expect(store.getSnapshot().windows.a?.open).toBe(true);
  });

  test("a controlled window only asks to close on Escape", async () => {
    const onOpenChange = vi.fn();
    const { store } = await renderDesktop(<Desk closeOnEscape open onOpenChange={onOpenChange} />);
    bar().focus();
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(store.getSnapshot().windows.a?.open).toBe(true);
  });
});

describe("focus", () => {
  test("opening a window from a trigger focuses the frame; Window.Close returns focus to the trigger", async () => {
    await renderDesktop(<Desk startOpen={false} trigger />);
    await userEvent.click(byId("open-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    await userEvent.click(byId("close-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("open-a")));
  });

  test("closing with Escape returns focus to the trigger as well", async () => {
    await renderDesktop(<Desk startOpen={false} trigger closeOnEscape />);
    await userEvent.click(byId("open-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("open-a")));
  });

  test("a trigger that was removed meanwhile leaves focus alone and throws nothing", async () => {
    const { store, rerender } = await renderDesktop(<Desk startOpen={false} trigger />);
    await userEvent.click(byId("open-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    await rerender(<Desk startOpen={false} trigger={false} />);
    store.close("a");
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).toBeNull());
    await Promise.resolve();
    expect(document.activeElement).toBe(document.body);
  });

  test("windows open at mount take no focus", async () => {
    await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    await vi.waitFor(() => expect(document.querySelector('[data-window="b"]')).not.toBeNull());
    expect(document.activeElement).toBe(document.body);
  });

  test("clicking an input inside an inactive window activates it and focus goes there directly", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    // b was opened last, so it is the active one.
    expect(store.getSnapshot().activeId).toBe("b");
    const focus = logFocus();
    try {
      await userEvent.click(byId("field-a"));
      expect(store.getSnapshot().activeId).toBe("a");
      await flushFrame();
      expect(document.activeElement).toBe(byId("field-a"));
      // The frame never held focus on the way: a screen reader would announce the dialog first.
      expect(focus.log).toEqual([byId("field-a")]);
    } finally {
      focus.stop();
    }
  });

  test("clicking a button inside an inactive window does not pass through the frame", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk tool />
        <Desk id="b" x={400} y={300} tool />
      </>,
    );
    byId("field-b").focus();
    byId("field-a").focus();
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    const focus = logFocus();
    try {
      await userEvent.click(byId("tool-b"));
      expect(store.getSnapshot().activeId).toBe("b");
      await flushFrame();
      // Where a click leaves focus differs by engine (Safari leaves a button unfocused and the
      // frame may take it); the frame must not have taken it first and let go again.
      expect(focus.log.slice(0, -1)).not.toContain(frameOf("b"));
    } finally {
      focus.stop();
    }
  });

  test("clicking the title bar of an inactive window focuses the title bar, not the frame first", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    byId("field-a").focus();
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    const focus = logFocus();
    try {
      await userEvent.click(bar("b"));
      expect(store.getSnapshot().activeId).toBe("b");
      await flushFrame();
      expect(document.activeElement).toBe(bar("b"));
      expect(focus.log).toEqual([bar("b")]);
    } finally {
      focus.stop();
    }
  });

  test("a press on a part of the window that takes no focus leaves focus with the frame", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk inner={<span data-testid="label-a">Label</span>} />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    byId("field-a").focus();
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    await userEvent.click(bar("b"));
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("b"));
    // Back to a through a press on a static element inside its title bar.
    await userEvent.click(byId("label-a"));
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    await flushFrame();
    expect(frameOf("a").contains(document.activeElement)).toBe(true);
  });

  test("closing the active window goes back to its opener, not to the window that became active", async () => {
    await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} startOpen={false} trigger />
      </>,
    );
    await userEvent.click(byId("open-b"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("b")));
    await userEvent.click(byId("close-b"));
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("open-b")));
  });

  test("closing the active window with no opener focuses the window that became active", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    frameOf("b").focus();
    store.close("b");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("a")));
  });

  test("closing the last window leaves focus where the browser puts it", async () => {
    const { store } = await renderDesktop(<Desk />);
    bar().focus();
    store.close("a");
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).toBeNull());
    expect(document.activeElement).toBe(document.body);
  });

  test("an opener that moved focus elsewhere meanwhile is not used", async () => {
    await renderDesktop(
      <>
        <Desk startOpen={false} trigger />
        <input data-testid="elsewhere" />
      </>,
    );
    await userEvent.click(byId("open-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    // Focus leaves the window for a field of the page, then the window closes.
    byId("elsewhere").focus();
    document.querySelector<HTMLElement>('[data-testid="close-a"]')?.click();
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).toBeNull());
    await Promise.resolve();
    expect(document.activeElement).toBe(byId("elsewhere"));
  });

  test("manager.activate moves focus into the frame unless it is already inside", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    store.activate("a");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("a")));
    store.activate("b");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("b")));
    store.activate("a");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("a")));
    byId("field-a").focus();
    store.activate("b");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("b")));
  });

  test("activating the window that already has focus in a field leaves the field focused", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    byId("field-b").focus();
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("b"));
    store.activate("b");
    await flushFrame();
    expect(document.activeElement).toBe(byId("field-b"));
  });

  test("minimizing the active window focuses the next one", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} />
      </>,
    );
    frameOf("b").focus();
    store.minimize("b");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("a")));
  });

  test("a window opened later through the store takes focus", async () => {
    const { store } = await renderDesktop(<Desk startOpen={false} />);
    store.open("a");
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
  });

  test("a controlled window opened by its prop takes focus, and a trigger gets it back", async () => {
    function Controlled() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button data-testid="toggle" onClick={() => setOpen(true)}>
            Show
          </button>
          <Desk startOpen={false} open={open} onOpenChange={setOpen} trigger />
        </>
      );
    }
    await renderDesktop(<Controlled />);
    await userEvent.click(byId("toggle"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    byId("close-a").click();
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).toBeNull());
    // Opened through the trigger, closed through the prop: focus returns to the trigger.
    await userEvent.click(byId("open-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    byId("close-a").click();
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("open-a")));
  });

  test("a parent that refuses the open leaves no opener behind for a later open", async () => {
    let openLater: () => void = () => undefined;
    function Parent() {
      const [open, setOpen] = useState(false);
      useEffect(() => {
        openLater = () => setOpen(true);
      }, []);
      // Refuses: the request is reported and ignored.
      return (
        <>
          <button data-testid="other">Other</button>
          <Desk
            startOpen={false}
            open={open}
            onOpenChange={(next) => !next && setOpen(false)}
            trigger
          />
        </>
      );
    }
    await renderDesktop(<Parent />);
    await userEvent.click(byId("open-a"));
    // A task passes without the window opening.
    await new Promise((resolve) => setTimeout(resolve, 20));
    byId("other").focus();
    openLater();
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).not.toBeNull());
    byId("close-a").click();
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("other")));
  });

  test("a parent that opens 50 ms later gets whatever is focused then, not the trigger", async () => {
    function Parent() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button data-testid="other">Other</button>
          <Desk
            startOpen={false}
            open={open}
            onOpenChange={(next) => {
              if (next) setTimeout(() => setOpen(true), 50);
              else setOpen(false);
            }}
            trigger
          />
        </>
      );
    }
    await renderDesktop(<Parent />);
    await userEvent.click(byId("open-a"));
    byId("other").focus();
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).not.toBeNull());
    byId("close-a").click();
    await vi.waitFor(() => expect(document.querySelector('[data-window="a"]')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("other")));
  });

  test("a parent that opens inside onOpenChange still gets the trigger back", async () => {
    function Parent() {
      const [open, setOpen] = useState(false);
      return <Desk startOpen={false} open={open} onOpenChange={setOpen} trigger />;
    }
    await renderDesktop(<Parent />);
    await userEvent.click(byId("open-a"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf()));
    byId("close-a").click();
    await vi.waitFor(() => expect(document.activeElement).toBe(byId("open-a")));
  });

  test("closing a window by the store while the user types in another leaves focus alone", async () => {
    const { store } = await renderDesktop(
      <>
        <Desk />
        <Desk id="b" x={400} y={300} startOpen={false} trigger />
      </>,
    );
    await userEvent.click(byId("open-b"));
    await vi.waitFor(() => expect(document.activeElement).toBe(frameOf("b")));
    await userEvent.click(byId("field-a"));
    expect(document.activeElement).toBe(byId("field-a"));
    store.close("b");
    await vi.waitFor(() => expect(document.querySelector('[data-window="b"]')).toBeNull());
    await flushFrame();
    expect(document.activeElement).toBe(byId("field-a"));
  });
});

describe("tab order", () => {
  function Pane({ id, x }: { id: string; x: number }) {
    return (
      <Window.Root
        id={id}
        defaultOpen
        defaultPosition={{ x, y: 50 }}
        defaultSize={{ width: 250, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid={`bar-${id}`}>
            <Window.Title>{id}</Window.Title>
            <Window.Minimize data-testid={`min-${id}`} />
            <Window.Close data-testid={`close-${id}`} />
          </Window.TitleBar>
          <input data-testid={`field-${id}`} aria-label={`Field ${id}`} />
          {(["top", "right", "bottom-right"] as const).map((direction) => (
            <Window.ResizeHandle key={direction} direction={direction} />
          ))}
        </Window.Frame>
      </Window.Root>
    );
  }

  const stops = [
    "bar-a",
    "min-a",
    "close-a",
    "field-a",
    "bar-b",
    "min-b",
    "close-b",
    "field-b",
    "after",
  ];
  const current = () => document.activeElement?.getAttribute("data-testid");

  test("Tab visits each window in turn and leaves after the last; Shift+Tab reverses", async () => {
    const store = createWindowManager();
    await renderApp(
      <WindowManager.Root manager={store}>
        <button data-testid="before">Before</button>
        <WindowManager.Boundary style={{ width: 800, height: 600 }} />
        <Pane id="a" x={20} />
        <Pane id="b" x={320} />
        <Pane id="c" x={20} />
        <button data-testid="after">After</button>
      </WindowManager.Root>,
    );
    store.minimize("c");
    await vi.waitFor(() => expect(frameOf("c").getAttribute("data-stage")).toBe("minimized"));
    // Start from a known place: the browser remembers where an earlier test left off.
    byId("before").focus();
    for (const stop of stops) {
      await userEvent.tab();
      expect(current()).toBe(stop);
    }
    for (let i = stops.length - 2; i >= 0; i--) {
      await userEvent.tab({ shift: true });
      expect(current()).toBe(stops[i]);
    }
  });
});

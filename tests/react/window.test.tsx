import { StrictMode, forwardRef, useEffect, useState, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { page, userEvent } from "vitest/browser";
import { describe, expect, test, vi } from "vitest";
import { Window, WindowManager, createWindowManager, useWindow, useWindows } from "../../src";
import type { Stage } from "../../src";
import { DesktopTree } from "../fixtures/desktopTree";
import { ErrorCatcher, failOnConsoleError, renderApp, renderDesktop } from "./helpers";

const errors = failOnConsoleError();

const frameOf = (id: string) => document.querySelector<HTMLElement>(`[data-window="${id}"]`);
const requireFrame = (id: string) => {
  const frame = frameOf(id);
  if (frame === null) throw new Error(`no frame for ${id}`);
  return frame;
};
const variable = (element: HTMLElement, name: string) => element.style.getPropertyValue(name);

/** An open window with a frame, the smallest thing that appears on screen. */
function Notes({
  id = "a",
  children,
  ...props
}: Partial<React.ComponentProps<typeof Window.Root>> & { children?: ReactNode }) {
  return (
    <Window.Root id={id} defaultOpen {...props}>
      <Window.Frame>{children}</Window.Frame>
    </Window.Root>
  );
}

describe("registration and rendering", () => {
  test("an open window renders one dialog frame inside the boundary", async () => {
    const { boundary } = await renderDesktop(<Notes />);
    expect(document.querySelectorAll('[data-window="a"]')).toHaveLength(1);
    const frame = requireFrame("a");
    expect(frame.getAttribute("role")).toBe("dialog");
    expect(frame.getAttribute("aria-modal")).toBe("false");
    expect(boundary().contains(frame)).toBe(true);
  });

  test("defaultPosition and defaultSize place the frame", async () => {
    const { boundary } = await renderDesktop(
      <Notes defaultPosition={{ x: 100, y: 50 }} defaultSize={{ width: 300, height: 200 }} />,
    );
    const frame = requireFrame("a");
    const at = boundary().getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    expect(box.left).toBeCloseTo(at.left + 100, 1);
    expect(box.top).toBeCloseTo(at.top + 50, 1);
    expect(box.width).toBeCloseTo(300, 1);
    expect(box.height).toBeCloseTo(200, 1);
    expect(variable(frame, "--window-x")).toBe("100px");
    expect(variable(frame, "--window-y")).toBe("50px");
    expect(variable(frame, "--window-width")).toBe("300px");
    expect(variable(frame, "--window-height")).toBe("200px");
  });

  test("without a size the frame is 480 x 320, and windows without a position are cascaded", async () => {
    await renderDesktop(
      <>
        <Notes id="a" />
        <Notes id="b" />
      </>,
    );
    const a = requireFrame("a");
    const b = requireFrame("b");
    expect(a.getBoundingClientRect().width).toBeCloseTo(480, 1);
    expect(a.getBoundingClientRect().height).toBeCloseTo(320, 1);
    expect([variable(a, "--window-x"), variable(a, "--window-y")]).toEqual(["32px", "32px"]);
    expect([variable(b, "--window-x"), variable(b, "--window-y")]).toEqual(["64px", "64px"]);
  });

  test("a closed window renders no frame, and keepMounted renders it hidden", async () => {
    const { rerender } = await renderDesktop(
      <Window.Root id="a">
        <Window.Frame />
      </Window.Root>,
    );
    expect(frameOf("a")).toBeNull();
    await rerender(
      <Window.Root id="a" keepMounted>
        <Window.Frame />
      </Window.Root>,
    );
    const frame = requireFrame("a");
    expect(frame.style.display).toBe("none");
    expect(getComputedStyle(frame).display).toBe("none");
  });

  test("the last opened window is active and topmost, and has the larger z", async () => {
    await renderDesktop(
      <>
        <Notes id="a" />
        <Notes id="b" />
      </>,
    );
    const a = requireFrame("a");
    const b = requireFrame("b");
    expect(b.hasAttribute("data-active")).toBe(true);
    expect(b.hasAttribute("data-topmost")).toBe(true);
    expect(a.hasAttribute("data-active")).toBe(false);
    expect(a.hasAttribute("data-topmost")).toBe(false);
    expect(Number(variable(b, "--window-z"))).toBeGreaterThan(Number(variable(a, "--window-z")));
    expect(a.dataset.stage).toBe("normal");
  });

  test("a consumer class with display and position cannot show a hidden frame or move a shown one", async () => {
    const style = document.createElement("style");
    style.textContent = ".mine { display: flex; position: relative; }";
    document.head.append(style);
    try {
      const { store, boundary } = await renderDesktop(
        <Window.Root id="a" defaultOpen defaultPosition={{ x: 40, y: 30 }}>
          <Window.Frame className="mine" />
        </Window.Root>,
      );
      const frame = requireFrame("a");
      expect(getComputedStyle(frame).position).toBe("absolute");
      expect(frame.getBoundingClientRect().left).toBeCloseTo(
        boundary().getBoundingClientRect().left + 40,
        1,
      );
      store.minimize("a");
      await vi.waitFor(() => expect(getComputedStyle(frame).display).toBe("none"));
      expect(frame.getBoundingClientRect().width).toBe(0);
    } finally {
      style.remove();
    }
  });

  test("a title part names the dialog, without one aria-label is used", async () => {
    await renderDesktop(
      <>
        <Window.Root id="a" defaultOpen>
          <Window.Frame>
            <Window.Title>Notes</Window.Title>
          </Window.Frame>
        </Window.Root>
        <Window.Root id="b" defaultOpen>
          <Window.Frame aria-label="Inspector" />
        </Window.Root>
        <Window.Root id="c" defaultOpen>
          <Window.Frame />
        </Window.Root>
      </>,
    );
    await expect.element(page.getByRole("dialog", { name: "Notes" })).toBeVisible();
    await expect.element(page.getByRole("dialog", { name: "Inspector" })).toBeVisible();
    // Nothing is invented for a frame that has neither.
    const frame = requireFrame("c");
    expect(frame.hasAttribute("aria-label")).toBe(false);
    expect(frame.hasAttribute("aria-labelledby")).toBe(false);
  });

  test("in development, a second frame in one root is warned about once, and the first stays the window's", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const { store } = await renderDesktop(
        <Window.Root id="a" defaultOpen title="Notes">
          <Window.Frame data-testid="one" />
          <Window.Frame data-testid="two" />
        </Window.Root>,
      );
      await vi.waitFor(() =>
        expect(warn.mock.calls.some((call) => String(call[0]).includes("Window.Frame"))).toBe(true),
      );
      const second = warn.mock.calls.filter((call) => String(call[0]).includes("second"));
      expect(second).toHaveLength(1);
      expect(String(second[0]?.[0])).toContain('"a"');
      // Focus goes to the first frame when the window is opened again.
      store.close("a");
      await vi.waitFor(() => expect(frameOf("a")).toBeNull());
      store.open("a");
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(page.getByTestId("one").element()),
      );
    } finally {
      warn.mockRestore();
    }
  });

  test("without a title part, the root's title names the dialog", async () => {
    await renderDesktop(
      <Window.Root id="d" defaultOpen title="Settings">
        <Window.Frame />
      </Window.Root>,
    );
    await expect.element(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    expect(requireFrame("d").getAttribute("aria-label")).toBe("Settings");
  });

  test("in development, a frame with no name at all is warned about once; a named one is not", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const tree = (tick: number) => (
        <>
          <Window.Root id="a" defaultOpen>
            <Window.Frame data-tick={tick}>
              <Window.Title>Notes</Window.Title>
            </Window.Frame>
          </Window.Root>
          <Window.Root id="b" defaultOpen>
            <Window.Frame aria-label="Inspector" />
          </Window.Root>
          <Window.Root id="d" defaultOpen title="Settings">
            <Window.Frame />
          </Window.Root>
          <span id="named-elsewhere">Palette</span>
          <Window.Root id="e" defaultOpen>
            <Window.Frame aria-labelledby="named-elsewhere" />
          </Window.Root>
          <Window.Root id="c" defaultOpen>
            <Window.Frame data-tick={tick} />
          </Window.Root>
        </>
      );
      const { rerender } = await renderDesktop(tree(0));
      await vi.waitFor(() => expect(warn).toHaveBeenCalled());
      await rerender(tree(1));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain('"c"');
    } finally {
      warn.mockRestore();
    }
  });

  test("two roots with the same id throw an error that names the id; the first stays intact", async () => {
    errors.allow();
    const caught: Error[] = [];
    const { store } = await renderDesktop(
      <>
        <ErrorCatcher onError={(error) => caught.push(error)}>
          <Notes id="a" />
        </ErrorCatcher>
        <ErrorCatcher onError={(error) => caught.push(error)}>
          <Window.Root id="a" />
        </ErrorCatcher>
      </>,
      { expectErrors: true },
    );
    expect(caught.length).toBeGreaterThan(0);
    for (const error of caught) {
      expect(error.message).toContain('"a"');
      expect(error.message).toContain("unique");
    }
    expect(frameOf("a")).not.toBeNull();
    expect(store.getSnapshot().ids).toEqual(["a"]);
  });

  test("in development, a duplicate root with a frame of its own reports the duplicate id, not a second frame", async () => {
    errors.allow();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const caught: Error[] = [];
      // Mounted later: the id is registered and open by then, so the duplicate's frame renders
      // and its effects run before its root's check.
      const tree = (second: boolean) => (
        <>
          <Notes id="a" title="First" />
          <ErrorCatcher onError={(error) => caught.push(error)}>
            {second ? <Notes id="a" title="Second" /> : null}
          </ErrorCatcher>
        </>
      );
      const { rerender } = await renderDesktop(tree(false), { expectErrors: true });
      await vi.waitFor(() => expect(frameOf("a")).not.toBeNull());
      await rerender(tree(true));
      await vi.waitFor(() => expect(caught.length).toBeGreaterThan(0));
      expect(caught[0]?.message).toContain("unique");
      await new Promise((resolve) => setTimeout(resolve, 20));
      const frameWarnings = warn.mock.calls.filter((call) =>
        String(call[0]).includes("second <Window.Frame>"),
      );
      expect(frameWarnings).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });

  test("a window registered under StrictMode is exactly what a single registration gives", async () => {
    const { store } = await renderDesktop(
      <>
        <Notes id="a" />
        <Notes id="b" />
      </>,
    );
    const state = store.getSnapshot();
    expect(state.ids).toEqual(["a", "b"]);
    expect(state.order).toEqual(["a", "b"]);
    expect(state.activeId).toBe("b");
    expect(state.windows.a?.rect).toEqual({ x: 32, y: 32, width: 480, height: 320 });
    expect(state.windows.b?.rect).toEqual({ x: 64, y: 64, width: 480, height: 320 });
  });

  test("unmounting a root removes its window from useWindows, mounting it again restores its place", async () => {
    function List() {
      return (
        <output data-testid="list">
          {useWindows()
            .map((info) => info.id)
            .join(",")}
        </output>
      );
    }
    const { store, rerender, screen } = await renderDesktop(
      <>
        <List />
        <Notes />
      </>,
    );
    await expect.element(screen.getByTestId("list")).toHaveTextContent("a");
    store.moveTo("a", { x: 200, y: 100 });
    await rerender(<List />);
    await expect.element(screen.getByTestId("list")).toHaveTextContent("");
    expect(frameOf("a")).toBeNull();
    await rerender(
      <>
        <List />
        <Notes />
      </>,
    );
    await expect.element(screen.getByTestId("list")).toHaveTextContent("a");
    expect(variable(requireFrame("a"), "--window-x")).toBe("200px");
    expect(variable(requireFrame("a"), "--window-y")).toBe("100px");
  });

  test("a frame appears only once the window is registered and the surface exists", async () => {
    const { store } = await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame />
      </Window.Root>,
    );
    expect(store.getSnapshot().windows.a?.placed).toBe(true);
    expect(requireFrame("a").style.visibility).toBe("");
  });

  test("a frame whose window is not placed yet is hidden, and shows when the surface has a size", async () => {
    const { store, boundary } = await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame />
      </Window.Root>,
      { size: { width: 0, height: 0 } },
    );
    expect(store.getSnapshot().windows.a?.placed).toBe(false);
    expect(requireFrame("a").style.visibility).toBe("hidden");
    boundary().style.width = "800px";
    boundary().style.height = "600px";
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.placed).toBe(true));
    await vi.waitFor(() => expect(requireFrame("a").style.visibility).toBe(""));
    expect(variable(requireFrame("a"), "--window-x")).toBe("32px");
  });

  test("the cycle key reaches a window's frame, also the new frame of a window that mounted again", async () => {
    const tree = (withA: boolean) => (
      <>
        {withA ? <Notes title="Notes" /> : null}
        <Notes id="b" title="Other" />
      </>
    );
    const { rerender } = await renderDesktop(tree(true));
    requireFrame("b").focus();
    await userEvent.keyboard("{F6}");
    await vi.waitFor(() => expect(document.activeElement).toBe(requireFrame("a")));
    // Unmounted, then mounted again: focus must reach the new frame, not the removed one.
    await rerender(tree(false));
    await vi.waitFor(() => expect(frameOf("a")).toBeNull());
    await rerender(tree(true));
    const remounted = requireFrame("a");
    requireFrame("b").focus();
    await userEvent.keyboard("{F6}");
    await vi.waitFor(() => expect(document.activeElement).toBe(remounted));
  });

  test("a pointer down or focus inside an inactive window activates it, once", async () => {
    const { store } = await renderDesktop(
      <>
        <Notes id="a">
          <input data-testid="in-a" />
        </Notes>
        <Notes id="b" />
      </>,
    );
    expect(store.getSnapshot().activeId).toBe("b");
    const activate = vi.spyOn(store, "activate");
    await userEvent.click(page.getByTestId("in-a"));
    expect(store.getSnapshot().activeId).toBe("a");
    expect(activate).toHaveBeenCalledTimes(1);
    await userEvent.click(page.getByTestId("in-a"));
    expect(activate).toHaveBeenCalledTimes(1);
    requireFrame("b").focus();
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("b"));
  });

  test("a rectangle change writes the variables and does not re-render the window's content", async () => {
    let renders = 0;
    function Content() {
      renders++;
      return <span>content</span>;
    }
    const { store } = await renderDesktop(
      <Notes>
        <Content />
      </Notes>,
      { strict: false },
    );
    const before = renders;
    store.moveTo("a", { x: 120, y: 90 });
    await vi.waitFor(() => expect(variable(requireFrame("a"), "--window-x")).toBe("120px"));
    store.resizeTo("a", { width: 333, height: 222 });
    expect(variable(requireFrame("a"), "--window-width")).toBe("333px");
    expect(renders).toBe(before);
  });
});

describe("parts outside their root", () => {
  test("Window.Frame and Window.Title outside a root throw an error that says so", async () => {
    errors.allow();
    const caught: Error[] = [];
    await renderDesktop(
      <ErrorCatcher onError={(error) => caught.push(error)}>
        <Window.Frame />
      </ErrorCatcher>,
      { expectErrors: true },
    );
    expect(caught.length).toBeGreaterThan(0);
    expect(caught[0]?.message).toContain("Window.Root");
  });

  test("a trigger outside a root and without windowId throws an error that says so", async () => {
    errors.allow();
    const caught: Error[] = [];
    await renderDesktop(
      <ErrorCatcher onError={(error) => caught.push(error)}>
        <Window.Trigger>Open</Window.Trigger>
      </ErrorCatcher>,
      { expectErrors: true },
    );
    expect(caught.length).toBeGreaterThan(0);
    expect(caught[0]?.message).toContain("windowId");
  });
});

describe("open state", () => {
  test("uncontrolled: the trigger opens, close closes, and onOpenChange fires once each", async () => {
    const onOpenChange = vi.fn();
    await renderDesktop(
      <Window.Root id="a" onOpenChange={onOpenChange}>
        <Window.Trigger>Open notes</Window.Trigger>
        <Window.Frame>
          <Window.Close style={{ width: 24, height: 24 }} />
        </Window.Frame>
      </Window.Root>,
    );
    expect(frameOf("a")).toBeNull();
    await userEvent.click(page.getByRole("button", { name: "Open notes" }));
    await vi.waitFor(() => expect(frameOf("a")).not.toBeNull());
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    await userEvent.click(page.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => expect(frameOf("a")).toBeNull());
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  test("controlled and closed, with a parent that ignores the change: the window stays closed", async () => {
    const onOpenChange = vi.fn();
    const tree = (open: boolean) => (
      <Window.Root id="a" open={open} onOpenChange={onOpenChange}>
        <Window.Trigger>Open notes</Window.Trigger>
        <Window.Frame />
      </Window.Root>
    );
    const { rerender } = await renderDesktop(tree(false));
    await userEvent.click(page.getByRole("button", { name: "Open notes" }));
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    expect(frameOf("a")).toBeNull();
    await rerender(tree(true));
    await vi.waitFor(() => expect(frameOf("a")).not.toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  test("controlled by state: the parent opens and closes it through onOpenChange", async () => {
    function Parent() {
      const [open, setOpen] = useState(false);
      return (
        <Window.Root id="a" open={open} onOpenChange={setOpen}>
          <Window.Trigger action="toggle">Toggle notes</Window.Trigger>
          <Window.Frame />
        </Window.Root>
      );
    }
    await renderDesktop(<Parent />);
    await userEvent.click(page.getByRole("button", { name: "Toggle notes" }));
    await vi.waitFor(() => expect(frameOf("a")).not.toBeNull());
    await userEvent.click(page.getByRole("button", { name: "Toggle notes" }));
    await vi.waitFor(() => expect(frameOf("a")).toBeNull());
  });

  test("controlled and closed from the store: onOpenChange(false) once, and the store is put back", async () => {
    const onOpenChange = vi.fn();
    const { store } = await renderDesktop(
      <Window.Root id="a" open onOpenChange={onOpenChange}>
        <Window.Frame />
      </Window.Root>,
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    store.close("a");
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(store.getSnapshot().windows.a?.open).toBe(true);
    await vi.waitFor(() => expect(frameOf("a")).not.toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  test("a trigger outside any root works with windowId, reports aria-expanded, and toggles", async () => {
    const { store } = await renderDesktop(
      <>
        <Window.Trigger windowId="a" action="toggle">
          Toggle notes
        </Window.Trigger>
        <Window.Root id="a">
          <Window.Frame />
        </Window.Root>
      </>,
    );
    const trigger = page.getByRole("button", { name: "Toggle notes" });
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger.element().hasAttribute("aria-controls")).toBe(false);
    await userEvent.click(trigger);
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
    await vi.waitFor(() => expect(frameOf("a")).not.toBeNull());
    // aria-controls names an element that is in the document.
    const controls = trigger.element().getAttribute("aria-controls");
    expect(controls).not.toBeNull();
    expect(document.getElementById(controls ?? "")).toBe(requireFrame("a"));
    expect(trigger.element().hasAttribute("data-open")).toBe(true);
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.open).toBe(false));
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger.element().hasAttribute("aria-controls")).toBe(false);
  });

  test("a toggle trigger on a minimized window is not expanded, and a click brings it back and focuses it", async () => {
    const { store } = await renderDesktop(
      <>
        <Window.Trigger windowId="a" action="toggle">
          Toggle notes
        </Window.Trigger>
        <Notes id="a" />
        <Notes id="b" />
      </>,
    );
    const trigger = page.getByRole("button", { name: "Toggle notes" });
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
    store.minimize("a");
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger.element().hasAttribute("aria-controls")).toBe(false);
    await userEvent.click(trigger);
    await vi.waitFor(() =>
      expect(store.getSnapshot().windows.a).toMatchObject({ open: true, stage: "normal" }),
    );
    expect(store.getSnapshot().activeId).toBe("a");
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(trigger.element().getAttribute("aria-controls") ?? "")).toBe(
      requireFrame("a"),
    );
  });

  test("a toggle trigger inside the root of a minimized window brings it back", async () => {
    const { store } = await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Trigger action="toggle">Toggle notes</Window.Trigger>
        <Window.Frame />
      </Window.Root>,
    );
    store.minimize("a");
    const trigger = page.getByRole("button", { name: "Toggle notes" });
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(trigger);
    await vi.waitFor(() =>
      expect(store.getSnapshot().windows.a).toMatchObject({ open: true, stage: "normal" }),
    );
  });

  test("a toggle-minimize trigger opens, brings forward, minimizes and brings back its window", async () => {
    const { store } = await renderDesktop(
      <>
        <Window.Trigger windowId="a" action="toggle-minimize">
          Task a
        </Window.Trigger>
        <Window.Root id="a">
          <Window.Frame />
        </Window.Root>
        <Notes id="b" />
      </>,
    );
    const trigger = page.getByRole("button", { name: "Task a" });
    const a = () => store.getSnapshot().windows.a;
    // Closed: it opens.
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(a()).toMatchObject({ open: true, stage: "normal" }));
    expect(store.getSnapshot().activeId).toBe("a");
    // Shown, but another window is the active one: it comes forward and is not minimized.
    store.activate("b");
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    expect(a()?.stage).toBe("normal");
    expect(store.getSnapshot().order.at(-1)).toBe("a");
    // Active: it is minimized, and stays open.
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(a()).toMatchObject({ open: true, stage: "minimized" }));
    await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
    // Minimized: it comes back.
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(a()).toMatchObject({ open: true, stage: "normal" }));
    expect(store.getSnapshot().activeId).toBe("a");
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
  });

  test("a toggle-minimize trigger takes a maximized window back to maximized", async () => {
    const { store } = await renderDesktop(
      <>
        <Window.Trigger windowId="a" action="toggle-minimize">
          Task a
        </Window.Trigger>
        <Notes id="a" />
      </>,
    );
    store.maximize("a");
    const trigger = page.getByRole("button", { name: "Task a" });
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("minimized"));
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("maximized"));
  });

  test("a toggle-minimize trigger minimizes a controlled window without asking its parent", async () => {
    const onOpenChange = vi.fn();
    const { store } = await renderDesktop(
      <Window.Root id="a" open onOpenChange={onOpenChange}>
        <Window.Trigger action="toggle-minimize">Task a</Window.Trigger>
        <Window.Frame />
      </Window.Root>,
    );
    const trigger = page.getByRole("button", { name: "Task a" });
    await userEvent.click(trigger);
    await vi.waitFor(() =>
      expect(store.getSnapshot().windows.a).toMatchObject({ open: true, stage: "minimized" }),
    );
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("normal"));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  test("a toggle-minimize trigger works from the keyboard, keeps focus and announces the minimize", async () => {
    const { store } = await renderDesktop(
      <>
        <Window.Trigger windowId="a" action="toggle-minimize">
          Task a
        </Window.Trigger>
        <Notes id="a" />
        <Notes id="b" />
      </>,
    );
    store.activate("a");
    const button = page.getByRole("button", { name: "Task a" }).element() as HTMLElement;
    await vi.waitFor(() => expect(document.activeElement).toBe(requireFrame("a")));
    button.focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("minimized"));
    // The window that becomes active inherits that from the minimize and takes no focus.
    expect(store.getSnapshot().activeId).toBe("b");
    await expect
      .poll(() => document.querySelector("[aria-live]")?.textContent, { timeout: 3000 })
      .toBe("Minimized");
    expect(document.activeElement).toBe(button);
    // Back: focus goes into the window, as after any restore.
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(document.activeElement).toBe(requireFrame("a")));
  });

  test("an inner trigger of a controlled, open window brings it forward and back from minimized", async () => {
    const onOpenChange = vi.fn();
    const { store } = await renderDesktop(
      <>
        <Window.Root id="a" open onOpenChange={onOpenChange}>
          <Window.Trigger>Show notes</Window.Trigger>
          <Window.Frame />
        </Window.Root>
        <Notes id="b" />
      </>,
    );
    expect(store.getSnapshot().activeId).toBe("b");
    const trigger = page.getByRole("button", { name: "Show notes" });
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    expect(store.getSnapshot().order.at(-1)).toBe("a");
    store.minimize("a");
    await userEvent.click(trigger);
    await vi.waitFor(() =>
      expect(store.getSnapshot().windows.a).toMatchObject({ open: true, stage: "normal" }),
    );
    expect(store.getSnapshot().activeId).toBe("a");
    // The open state never changed, so the parent was not asked for anything.
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  test("a trigger for a window that does not exist has no aria-expanded", async () => {
    await renderDesktop(<Window.Trigger windowId="ghost">Open ghost</Window.Trigger>);
    const element = page.getByRole("button", { name: "Open ghost" }).element();
    expect(element.hasAttribute("aria-expanded")).toBe(false);
    expect(element.hasAttribute("aria-controls")).toBe(false);
    await userEvent.click(page.getByRole("button", { name: "Open ghost" }));
  });

  test("an outside trigger of a controlled window reports and reverts", async () => {
    const onOpenChange = vi.fn();
    const { store } = await renderDesktop(
      <>
        <Window.Trigger windowId="a">Open notes</Window.Trigger>
        <Window.Root id="a" open={false} onOpenChange={onOpenChange}>
          <Window.Frame />
        </Window.Root>
      </>,
    );
    await userEvent.click(page.getByRole("button", { name: "Open notes" }));
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    expect(store.getSnapshot().windows.a?.open).toBe(false);
    expect(frameOf("a")).toBeNull();
  });

  test("minimize hides the frame and keeps its content mounted", async () => {
    await renderDesktop(
      <Notes>
        <input data-testid="field" />
        <Window.Minimize style={{ width: 24, height: 24 }} />
      </Notes>,
    );
    const field = page.getByTestId("field");
    await userEvent.fill(field, "draft");
    const element = field.element() as HTMLInputElement;
    await userEvent.click(page.getByRole("button", { name: "Minimize" }));
    await vi.waitFor(() => expect(getComputedStyle(requireFrame("a")).display).toBe("none"));
    expect(requireFrame("a").dataset.stage).toBe("minimized");
    expect(element.isConnected).toBe(true);
    expect(element.value).toBe("draft");
  });

  test("hideWhenMinimized={false} keeps a minimized frame in the layout", async () => {
    const { store } = await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame hideWhenMinimized={false} />
      </Window.Root>,
    );
    store.minimize("a");
    await vi.waitFor(() => expect(requireFrame("a").dataset.stage).toBe("minimized"));
    expect(requireFrame("a").style.display).toBe("");
  });

  test("maximize fills the boundary, is named Restore while maximized, and restores", async () => {
    const { boundary } = await renderDesktop(
      <Notes>
        <Window.Maximize style={{ width: 24, height: 24 }} />
      </Notes>,
    );
    await userEvent.click(page.getByRole("button", { name: "Maximize" }));
    await expect.element(page.getByRole("button", { name: "Restore" })).toBeVisible();
    const frame = requireFrame("a");
    await vi.waitFor(() => expect(frame.dataset.stage).toBe("maximized"));
    const at = boundary().getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    expect([box.left, box.top, box.width, box.height]).toEqual([
      at.left,
      at.top,
      at.width,
      at.height,
    ]);
    await userEvent.click(page.getByRole("button", { name: "Restore" }));
    await vi.waitFor(() => expect(frame.dataset.stage).toBe("normal"));
    await expect.element(page.getByRole("button", { name: "Maximize" })).toBeVisible();
    expect(frame.getBoundingClientRect().width).toBeCloseTo(480, 1);
  });

  test("snap puts the frame on the left half", async () => {
    const { boundary } = await renderDesktop(
      <Notes>
        <Window.Snap zone="left" style={{ width: 24, height: 24 }} />
      </Notes>,
    );
    await expect.element(page.getByRole("button", { name: "Snap left" })).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Snap left" }));
    const frame = requireFrame("a");
    await vi.waitFor(() => expect(frame.dataset.zone).toBe("left"));
    expect(frame.dataset.stage).toBe("snapped");
    const at = boundary().getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    expect(box.left).toBeCloseTo(at.left, 1);
    expect(box.width).toBeCloseTo(at.width / 2, 1);
    expect(box.height).toBeCloseTo(at.height, 1);
  });

  test("buttons are type=button, label themselves only without children, and respect preventDefault and disabled", async () => {
    const { store } = await renderDesktop(
      <Notes>
        <Window.Close data-testid="plain" style={{ width: 24, height: 24 }} />
        <Window.Minimize data-testid="text">Shrink</Window.Minimize>
        <Window.Maximize
          data-testid="blocked"
          style={{ width: 24, height: 24 }}
          onClick={(event) => event.preventDefault()}
        />
        <Window.Snap data-testid="off" zone="right" disabled style={{ width: 24, height: 24 }} />
      </Notes>,
    );
    const plain = page.getByTestId("plain").element();
    expect(plain.getAttribute("type")).toBe("button");
    expect(plain.getAttribute("aria-label")).toBe("Close");
    expect(plain.hasAttribute("data-no-drag")).toBe(true);
    const text = page.getByTestId("text").element();
    expect(text.hasAttribute("aria-label")).toBe(false);
    expect(text.hasAttribute("data-no-drag")).toBe(true);
    await userEvent.click(page.getByTestId("blocked"));
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
    expect(page.getByTestId("off").element().hasAttribute("disabled")).toBe(true);
    expect(page.getByTestId("off").element().getAttribute("aria-label")).toBe("Snap right");
  });

  test("useWindow inside a root reports its window, and maximize works", async () => {
    function Probe() {
      const win = useWindow();
      return (
        <>
          <output data-testid="probe">
            {`${win.id}|${String(win.isOpen)}|${win.stage}|${String(win.isActive)}`}
          </output>
          <button type="button" onClick={win.maximize}>
            Grow
          </button>
        </>
      );
    }
    const { screen } = await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Probe />
      </Window.Root>,
    );
    await expect.element(screen.getByTestId("probe")).toHaveTextContent("a|true|normal|true");
    await userEvent.click(page.getByRole("button", { name: "Grow" }));
    await expect.element(screen.getByTestId("probe")).toHaveTextContent("a|true|maximized|true");
  });

  test("useWindow('missing') reports a closed window and its actions do nothing", async () => {
    const results: ReturnType<typeof useWindow>[] = [];
    function Probe() {
      results.push(useWindow("missing"));
      return null;
    }
    const { store } = await renderDesktop(<Probe />);
    const result = results.at(-1);
    expect(result).toBeDefined();
    if (result === undefined) return;
    expect(result.isOpen).toBe(false);
    expect(result.isActive).toBe(false);
    expect(result.stage).toBe("normal");
    expect(result.zone).toBeNull();
    expect(result.rect).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    result.open();
    result.maximize();
    result.moveTo({ x: 5, y: 5 });
    expect(store.getSnapshot().ids).toEqual([]);
  });

  test("useWindow outside a root without an id throws, and the actions keep their identity", async () => {
    errors.allow();
    const caught: Error[] = [];
    function Bad() {
      useWindow();
      return null;
    }
    await renderDesktop(
      <ErrorCatcher onError={(error) => caught.push(error)}>
        <Bad />
      </ErrorCatcher>,
      { expectErrors: true },
    );
    expect(caught.length).toBeGreaterThan(0);
    expect(caught[0]?.message).toContain("useWindow");

    const seen: ReturnType<typeof useWindow>[] = [];
    function Probe() {
      seen.push(useWindow("a"));
      return null;
    }
    const { store } = await renderDesktop(
      <>
        <Probe />
        <Notes />
      </>,
    );
    // StrictMode throws away the first render of a mount, so compare the settled render
    // with the one after a change.
    await vi.waitFor(() => expect(seen.at(-1)?.rect.width).toBe(480));
    const first = seen.at(-1);
    store.moveTo("a", { x: 10, y: 10 });
    await vi.waitFor(() => expect(seen.at(-1)?.rect.x).toBe(10));
    const last = seen.at(-1);
    expect(last).not.toBe(first);
    expect(last?.maximize).toBe(first?.maximize);
    expect(last?.moveTo).toBe(first?.moveTo);
    expect(last?.close).toBe(first?.close);
  });

  test("reveal() from useWindow brings a window that sticks out back inside", async () => {
    const seen: ReturnType<typeof useWindow>[] = [];
    function Probe() {
      seen.push(useWindow("a"));
      return null;
    }
    const { store } = await renderDesktop(
      <>
        <Probe />
        <Notes />
      </>,
    );
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.placed).toBe(true));
    store.setRect("a", { x: 700, y: 500, width: 300, height: 200 });
    await vi.waitFor(() => expect(seen.at(-1)?.rect.x).toBe(700));
    seen.at(-1)?.reveal();
    await vi.waitFor(() =>
      expect(store.getSnapshot().windows.a?.rect).toEqual({
        x: 500,
        y: 400,
        width: 300,
        height: 200,
      }),
    );
  });

  test("useWindow() returns the same object while the window does not change, so an effect can depend on it", async () => {
    const runs = vi.fn();
    function Probe({ tick }: { tick: number }) {
      const win = useWindow("a");
      useEffect(() => {
        runs(win.rect.x);
      }, [win]);
      return <span data-tick={tick} />;
    }
    const tree = (tick: number) => (
      <>
        <Probe tick={tick} />
        <Notes />
      </>
    );
    const { store, rerender } = await renderDesktop(tree(0), { strict: false });
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.placed).toBe(true));
    await vi.waitFor(() => expect(runs).toHaveBeenLastCalledWith(32));
    const settled = runs.mock.calls.length;
    await rerender(tree(1));
    await rerender(tree(2));
    expect(runs).toHaveBeenCalledTimes(settled);
    store.moveTo("a", { x: 10, y: 10 });
    await vi.waitFor(() => expect(runs).toHaveBeenLastCalledWith(10));
    expect(runs).toHaveBeenCalledTimes(settled + 1);
  });

  test("a changed minSize reaches the store and grows the window", async () => {
    const tree = (minSize: { width: number; height: number }) => (
      <Notes defaultSize={{ width: 300, height: 200 }} minSize={minSize} />
    );
    const { store, rerender } = await renderDesktop(tree({ width: 150, height: 100 }));
    expect(store.getSnapshot().windows.a?.rect.width).toBe(300);
    await rerender(tree({ width: 400, height: 260 }));
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.rect.width).toBe(400));
    expect(store.getSnapshot().windows.a?.rect.height).toBe(260);
    await vi.waitFor(() => expect(variable(requireFrame("a"), "--window-width")).toBe("400px"));
  });

  test("an inline object prop does not reconfigure the store on every render", async () => {
    const tree = (tick: number) => (
      <Notes minSize={{ width: 150, height: 100 }} snap={{ grid: 8 }} data-tick={tick} />
    );
    const { store, rerender } = await renderDesktop(tree(0), { strict: false });
    const configure = vi.spyOn(store, "configure");
    await rerender(tree(1));
    await rerender(tree(2));
    expect(configure).not.toHaveBeenCalled();
  });

  test("a changed alwaysOnTop puts the window above the active one", async () => {
    const tree = (pinned: boolean) => (
      <>
        <Notes id="a" alwaysOnTop={pinned} />
        <Notes id="b" />
      </>
    );
    const { store, rerender } = await renderDesktop(tree(false));
    expect(store.getSnapshot().order).toEqual(["a", "b"]);
    await rerender(tree(true));
    await vi.waitFor(() => expect(store.getSnapshot().order).toEqual(["b", "a"]));
    expect(Number(variable(requireFrame("a"), "--window-z"))).toBeGreaterThan(
      Number(variable(requireFrame("b"), "--window-z")),
    );
  });

  test("a changed title reaches useWindows", async () => {
    function List() {
      return (
        <output data-testid="titles">
          {useWindows()
            .map((info) => info.title)
            .join(",")}
        </output>
      );
    }
    const tree = (title: string) => (
      <>
        <List />
        <Notes title={title} />
      </>
    );
    const { rerender, screen } = await renderDesktop(tree("One"));
    await expect.element(screen.getByTestId("titles")).toHaveTextContent("One");
    await rerender(tree("Two"));
    await expect.element(screen.getByTestId("titles")).toHaveTextContent("Two");
  });

  test("onStageChange fires for maximized then normal, onRectChangeEnd once per command, and neither on mount", async () => {
    const onStageChange = vi.fn();
    const onRectChangeEnd = vi.fn();
    const onRectChange = vi.fn();
    const { store } = await renderDesktop(
      <Notes
        onStageChange={onStageChange}
        onRectChangeEnd={onRectChangeEnd}
        onRectChange={onRectChange}
      />,
    );
    expect(onStageChange).not.toHaveBeenCalled();
    expect(onRectChangeEnd).not.toHaveBeenCalled();
    expect(onRectChange).not.toHaveBeenCalled();
    store.maximize("a");
    expect(onStageChange.mock.calls).toEqual([["maximized"]]);
    expect(onRectChangeEnd.mock.calls).toEqual([[{ x: 0, y: 0, width: 800, height: 600 }]]);
    expect(onRectChange.mock.calls).toEqual([[{ x: 0, y: 0, width: 800, height: 600 }]]);
    store.restore("a");
    expect(onStageChange.mock.calls).toEqual([["maximized"], ["normal"]]);
    expect(onRectChangeEnd).toHaveBeenCalledTimes(2);
    expect(onRectChangeEnd.mock.calls[1]).toEqual([{ x: 32, y: 32, width: 480, height: 320 }]);
  });

  test("onRectChange follows a gesture frame by frame, onRectChangeEnd only when it lands", async () => {
    const onRectChange = vi.fn();
    const onRectChangeEnd = vi.fn();
    const { store } = await renderDesktop(
      <Notes onRectChange={onRectChange} onRectChangeEnd={onRectChangeEnd} />,
    );
    const gesture = store.beginGesture("a", "move", { x: 40, y: 40 });
    expect(gesture).not.toBeNull();
    gesture?.update({ x: 60, y: 50 });
    gesture?.update({ x: 80, y: 60 });
    expect(onRectChange).toHaveBeenCalledTimes(2);
    expect(onRectChangeEnd).not.toHaveBeenCalled();
    expect(variable(requireFrame("a"), "--window-x")).toBe("72px");
    gesture?.commit();
    await vi.waitFor(() => expect(onRectChangeEnd).toHaveBeenCalledTimes(1));
    expect(onRectChangeEnd.mock.calls[0]?.[0]).toMatchObject({ x: 72, y: 52 });
  });

  test("an inline callback does not re-subscribe anything and the newest one is called", async () => {
    const first = vi.fn<(stage: Stage) => void>();
    const second = vi.fn<(stage: Stage) => void>();
    const { store, rerender } = await renderDesktop(<Notes onStageChange={(s) => first(s)} />, {
      strict: false,
    });
    const subscribe = vi.spyOn(store, "subscribe");
    const subscribeRect = vi.spyOn(store, "subscribeRect");
    await rerender(<Notes onStageChange={(s) => second(s)} />);
    expect(subscribe).not.toHaveBeenCalled();
    expect(subscribeRect).not.toHaveBeenCalled();
    store.maximize("a");
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.calls).toEqual([["maximized"]]);
  });
});

describe("mounted without a manager", () => {
  test("a window root outside a manager root throws an error that says so", async () => {
    errors.allow();
    const caught: Error[] = [];
    await renderApp(
      <ErrorCatcher onError={(error) => caught.push(error)}>
        <Window.Root id="a" />
      </ErrorCatcher>,
      { expectErrors: true },
    );
    expect(caught.length).toBeGreaterThan(0);
    expect(caught[0]?.message).toContain("WindowManager.Root");
  });
});

describe("hydration", () => {
  test("hydrating the server markup of the fixed tree logs nothing and the window is visible afterwards", async () => {
    const tree = (
      <StrictMode>
        <DesktopTree />
      </StrictMode>
    );
    const container = document.createElement("div");
    // On React 18 the server renderer warns about layout effects when it runs in a browser
    // (where the library cannot tell it is not hydrating). Only what hydration logs counts.
    errors.allow();
    const logged = vi.spyOn(console, "error");
    container.innerHTML = renderToString(tree);
    const afterServerRender = logged.mock.calls.length;
    document.body.append(container);
    expect(container.querySelector("[data-window]:not([data-window-surface])")).toBeNull();
    const recoverable = vi.fn();
    const root = hydrateRoot(container, tree, { onRecoverableError: recoverable });
    try {
      await vi.waitFor(() =>
        expect(container.querySelector('[data-window="notes"]')).not.toBeNull(),
      );
      const frame = container.querySelector<HTMLElement>('[data-window="notes"]');
      expect(frame?.style.visibility).toBe("");
      expect(frame?.getBoundingClientRect().width).toBeCloseTo(480, 1);
      expect(recoverable).not.toHaveBeenCalled();
      expect(logged.mock.calls.slice(afterServerRender)).toEqual([]);
    } finally {
      root.unmount();
      container.remove();
    }
  });
});

describe("fix round 1", () => {
  test("limits, pin and title are in place at registration, and nothing is configured at mount", async () => {
    const store = createWindowManager();
    const configure = vi.spyOn(store, "configure");
    const onRectChangeEnd = vi.fn();
    await renderDesktop(
      <Notes
        defaultSize={{ width: 200, height: 200 }}
        minSize={{ width: 300, height: 300 }}
        onRectChangeEnd={onRectChangeEnd}
      />,
      { root: { manager: store } },
    );
    expect(store.getSnapshot().windows.a?.rect).toMatchObject({ width: 300, height: 300 });
    expect(onRectChangeEnd).not.toHaveBeenCalled();
    expect(configure).not.toHaveBeenCalled();
  });

  test("a maxSize at mount caps the first rectangle", async () => {
    const { store } = await renderDesktop(
      <Notes defaultSize={{ width: 600, height: 400 }} maxSize={{ width: 300, height: 200 }} />,
    );
    expect(store.getSnapshot().windows.a?.rect).toMatchObject({ width: 300, height: 200 });
  });

  test("alwaysOnTop is in the store from the first notification that lists the window", async () => {
    const store = createWindowManager();
    // Subscribed before anything mounts: what registration itself produced, not a later configure.
    const first: Record<string, { pinned: boolean; order: readonly string[] }> = {};
    store.subscribe(() => {
      const state = store.getSnapshot();
      for (const [id, win] of Object.entries(state.windows)) {
        first[id] ??= { pinned: win.alwaysOnTop, order: state.order };
      }
    });
    await renderDesktop(
      <>
        <Notes id="a" alwaysOnTop />
        <Notes id="b" />
      </>,
      { root: { manager: store } },
    );
    expect(first.a?.pinned).toBe(true);
    expect(first.b?.order).toEqual(["b", "a"]);
    store.activate("b");
    expect(store.getSnapshot().order).toEqual(["b", "a"]);
  });

  test("the title is in the store from the first notification that lists the window", async () => {
    const store = createWindowManager();
    const titles: (string | undefined)[] = [];
    let seen = false;
    store.subscribe(() => {
      const win = store.getSnapshot().windows.a;
      if (win !== undefined && !seen) {
        seen = true;
        titles.push(win.title);
      }
    });
    await renderDesktop(<Notes title="Notes" />, { root: { manager: store }, strict: false });
    expect(titles).toEqual(["Notes"]);
  });

  test("changing the id of a mounted root registers the new id with the current props", async () => {
    const tree = (id: string, min: number) => (
      <Notes
        id={id}
        defaultSize={{ width: 200, height: 200 }}
        minSize={{ width: min, height: min }}
      />
    );
    const { store, rerender } = await renderDesktop(tree("a", 150));
    expect(store.getSnapshot().windows.a?.rect.width).toBe(200);
    await rerender(tree("b", 350));
    await vi.waitFor(() => expect(store.getSnapshot().ids).toEqual(["b"]));
    expect(store.getSnapshot().windows.b?.rect.width).toBe(350);
  });

  describe("default button labels", () => {
    const icon = <svg width="10" height="10" aria-hidden="true" />;
    const nameOf = async (node: ReactNode, testId = "b") => {
      await renderDesktop(<Notes>{node}</Notes>);
      return page.getByTestId(testId).element().getAttribute("aria-label");
    };

    test("an icon-only button gets the label", async () => {
      expect(await nameOf(<Window.Close data-testid="b">{icon}</Window.Close>)).toBe("Close");
      await expect.element(page.getByRole("button", { name: "Close" })).toBeVisible();
    });

    test("text children, nested text and numbers keep the button unlabelled", async () => {
      await renderDesktop(
        <Notes>
          <Window.Close data-testid="t1">Kapat</Window.Close>
          <Window.Minimize data-testid="t2">
            <span>
              <b>Küçült</b>
            </span>
          </Window.Minimize>
          <Window.Maximize data-testid="t3">{[icon, 7]}</Window.Maximize>
        </Notes>,
      );
      for (const id of ["t1", "t2", "t3"]) {
        expect(page.getByTestId(id).element().hasAttribute("aria-label")).toBe(false);
      }
      await expect.element(page.getByRole("button", { name: "Kapat" })).toBeVisible();
    });

    test("an empty or whitespace-only string is no text", async () => {
      expect(await nameOf(<Window.Close data-testid="b">{"  "}</Window.Close>)).toBe("Close");
    });

    test("a glyph is no text: ×, ✕, —, □ and _ get the label, Close and X do not", async () => {
      await renderDesktop(
        <Notes>
          <Window.Close data-testid="g1">×</Window.Close>
          <Window.Close data-testid="g2">✕</Window.Close>
          <Window.Minimize data-testid="g3">—</Window.Minimize>
          <Window.Maximize data-testid="g4">
            <span aria-hidden="true">□</span>
          </Window.Maximize>
          <Window.Minimize data-testid="g5">_</Window.Minimize>
          <Window.Close data-testid="t1">Close</Window.Close>
          <Window.Close data-testid="t2">X</Window.Close>
        </Notes>,
      );
      const label = (testId: string) =>
        page.getByTestId(testId).element().getAttribute("aria-label");
      expect(["g1", "g2", "g3", "g4", "g5"].map(label)).toEqual([
        "Close",
        "Close",
        "Minimize",
        "Maximize",
        "Minimize",
      ]);
      expect(label("t1")).toBeNull();
      expect(label("t2")).toBeNull();
    });

    test("the consumer's aria-label or aria-labelledby wins", async () => {
      await renderDesktop(
        <Notes>
          <Window.Close data-testid="l1" aria-label="Dismiss">
            {icon}
          </Window.Close>
          <span id="lbl">Named</span>
          <Window.Minimize data-testid="l2" aria-labelledby="lbl">
            {icon}
          </Window.Minimize>
        </Notes>,
      );
      expect(page.getByTestId("l1").element().getAttribute("aria-label")).toBe("Dismiss");
      expect(page.getByTestId("l2").element().hasAttribute("aria-label")).toBe(false);
    });

    test("a render function receives the default label, a render element with text does not get it", async () => {
      await renderDesktop(
        <Notes>
          <Window.Close data-testid="f1" render={(props) => <button {...props}>{icon}</button>} />
          <Window.Minimize data-testid="f2" render={<button>Shrink</button>} />
        </Notes>,
      );
      expect(page.getByTestId("f1").element().getAttribute("aria-label")).toBe("Close");
      expect(page.getByTestId("f2").element().hasAttribute("aria-label")).toBe(false);
    });
  });

  describe("aria-controls and the frame id", () => {
    const danglingControls = () =>
      [...document.querySelectorAll("[aria-controls]")].filter(
        (element) => document.getElementById(element.getAttribute("aria-controls") ?? "") === null,
      );

    test("every aria-controls resolves while the window is closed, open, minimized and kept mounted", async () => {
      const { store } = await renderDesktop(
        <>
          <Window.Trigger windowId="a">Open a</Window.Trigger>
          <Window.Trigger windowId="k">Open k</Window.Trigger>
          <Window.Root id="a">
            <Window.Frame />
          </Window.Root>
          <Window.Root id="k" keepMounted>
            <Window.Frame />
          </Window.Root>
        </>,
      );
      expect(document.querySelectorAll("[aria-controls]")).toHaveLength(0);
      store.open("a");
      store.open("k");
      await vi.waitFor(() => expect(document.querySelectorAll("[aria-controls]")).toHaveLength(2));
      expect(danglingControls()).toEqual([]);
      store.minimize("a");
      await vi.waitFor(() => expect(requireFrame("a").dataset.stage).toBe("minimized"));
      // A minimized window is not shown, so its trigger no longer points at it.
      await vi.waitFor(() => expect(document.querySelectorAll("[aria-controls]")).toHaveLength(1));
      expect(danglingControls()).toEqual([]);
      store.close("k");
      await vi.waitFor(() => expect(document.querySelectorAll("[aria-controls]")).toHaveLength(0));
      expect(requireFrame("k").style.display).toBe("none");
      expect(danglingControls()).toEqual([]);
      store.restore("a");
      await vi.waitFor(() => expect(document.querySelectorAll("[aria-controls]")).toHaveLength(1));
      expect(danglingControls()).toEqual([]);
      store.close("a");
      await vi.waitFor(() => expect(document.querySelectorAll("[aria-controls]")).toHaveLength(0));
    });

    test("a consumer id on the frame is not applied; data-window is the hook", async () => {
      await renderDesktop(
        <>
          <Window.Trigger windowId="a">Open a</Window.Trigger>
          <Window.Root id="a" defaultOpen>
            {/* @ts-expect-error the frame's id belongs to the library */}
            <Window.Frame id="mine" />
          </Window.Root>
        </>,
      );
      expect(document.getElementById("mine")).toBeNull();
      expect(danglingControls()).toEqual([]);
      const controls = page
        .getByRole("button", { name: "Open a" })
        .element()
        .getAttribute("aria-controls");
      expect(document.getElementById(controls ?? "")).toBe(requireFrame("a"));
    });
  });

  test("a title that is swapped by key leaves the frame labelled by the new one", async () => {
    const tree = (key: string) => (
      <Window.Root id="a" defaultOpen>
        <Window.Frame>
          <Window.Title key={key}>{key}</Window.Title>
        </Window.Frame>
      </Window.Root>
    );
    const { rerender } = await renderDesktop(tree("one"));
    await expect.element(page.getByRole("dialog", { name: "one" })).toBeVisible();
    await rerender(tree("two"));
    await expect.element(page.getByRole("dialog", { name: "two" })).toBeVisible();
    const labelled = requireFrame("a").getAttribute("aria-labelledby");
    expect(document.getElementById(labelled ?? "")?.textContent).toBe("two");
  });

  test("with two titles, removing one keeps the frame labelled by the other", async () => {
    const tree = (both: boolean) => (
      <Window.Root id="a" defaultOpen>
        <Window.Frame>
          {both ? <Window.Title key="x">first</Window.Title> : null}
          <Window.Title key="y">second</Window.Title>
        </Window.Frame>
      </Window.Root>
    );
    const { rerender } = await renderDesktop(tree(true));
    await rerender(tree(false));
    const labelled = requireFrame("a").getAttribute("aria-labelledby");
    expect(document.getElementById(labelled ?? "")?.textContent).toBe("second");
  });

  test("after a controlled revert the callbacks see the state as it is after it", async () => {
    const onStageChange = vi.fn<(stage: Stage) => void>();
    const onOpenChange = vi.fn();
    const { store } = await renderDesktop(
      <Window.Root id="a" open onOpenChange={onOpenChange} onStageChange={onStageChange}>
        <Window.Frame />
      </Window.Root>,
    );
    const layout = store.getLayout();
    const entry = layout.windows.a;
    if (entry === undefined) throw new Error("no entry");
    // One commit that closes and minimizes; putting the store back opens and restores it.
    store.setLayout({
      ...layout,
      windows: { a: { ...entry, open: false, stage: "minimized", prevStage: "normal" } },
    });
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(onStageChange.mock.calls).toEqual([["minimized"], ["normal"]]);
    expect(store.getSnapshot().windows.a).toMatchObject({ open: true, stage: "normal" });
  });

  test("a refit that leaves the rectangle as it was does not fire onRectChangeEnd", async () => {
    const onRectChangeEnd = vi.fn();
    const { store } = await renderDesktop(<Notes onRectChangeEnd={onRectChangeEnd} />);
    store.setBounds({ width: 900, height: 700 });
    expect(store.getSnapshot().bounds.width).toBe(900);
    expect(onRectChangeEnd).not.toHaveBeenCalled();
  });

  describe("type=button follows the element that renders", () => {
    test("a render element of another type gets no type, a button and the default do", async () => {
      await renderDesktop(
        <>
          <Notes id="a">
            <Window.Close data-testid="c1" render={<a href="#x">Close it</a>} />
            <Window.Minimize data-testid="c2">Min</Window.Minimize>
            <Window.Maximize data-testid="c3" render={<button>Max</button>} />
          </Notes>
          <Window.Trigger windowId="a" data-testid="t1" render={<a href="#y">Link trigger</a>} />
        </>,
      );
      expect(page.getByTestId("c1").element().hasAttribute("type")).toBe(false);
      expect(page.getByTestId("c2").element().getAttribute("type")).toBe("button");
      expect(page.getByTestId("c3").element().getAttribute("type")).toBe("button");
      expect(page.getByTestId("t1").element().hasAttribute("type")).toBe(false);
    });

    test("a render function receives the type and decides", async () => {
      let received: string | undefined;
      await renderDesktop(
        <Notes>
          <Window.Close
            data-testid="fn"
            render={(props) => {
              received = props.type;
              return <button {...props}>x</button>;
            }}
          />
        </Notes>,
      );
      expect(received).toBe("button");
    });
  });

  test("a hidden frame is aria-hidden, so a forced-visible one exposes no second dialog", async () => {
    const style = document.createElement("style");
    style.textContent = ".forced { display: block !important; }";
    document.head.append(style);
    try {
      const { store } = await renderDesktop(
        <>
          <Notes id="a">
            <span>one</span>
          </Notes>
          <Window.Root id="k" keepMounted>
            <Window.Frame className="forced" aria-label="Kept" />
          </Window.Root>
        </>,
      );
      expect(requireFrame("a").hasAttribute("aria-hidden")).toBe(false);
      expect(requireFrame("k").getAttribute("aria-hidden")).toBe("true");
      store.minimize("a");
      await vi.waitFor(() => expect(requireFrame("a").getAttribute("aria-hidden")).toBe("true"));
      expect(page.getByRole("dialog", { name: "Kept" }).elements()).toHaveLength(0);
      store.restore("a");
      await vi.waitFor(() => expect(requireFrame("a").hasAttribute("aria-hidden")).toBe(false));
    } finally {
      style.remove();
    }
  });

  describe("a component render element inside a form", () => {
    const DesignButton = forwardRef<HTMLButtonElement, React.ComponentProps<"button">>(
      function DesignButton(props, ref) {
        return <button {...props} ref={ref} />;
      },
    );
    test("Window.Trigger and Window.Close do not submit the form", async () => {
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      // The boundary is inside the form, so the frame's DOM is too.
      await renderApp(
        <WindowManager.Root>
          <form onSubmit={onSubmit}>
            <WindowManager.Boundary style={{ width: 800, height: 600 }} />
            <Window.Trigger
              windowId="a"
              data-testid="trigger"
              render={<DesignButton>Open</DesignButton>}
            />
            <Notes id="a">
              <Window.Close data-testid="close" render={<DesignButton>Shut</DesignButton>} />
            </Notes>
          </form>
        </WindowManager.Root>,
      );
      expect(page.getByTestId("trigger").element().getAttribute("type")).toBe("button");
      await userEvent.click(page.getByTestId("close"));
      await userEvent.click(page.getByTestId("trigger"));
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });
});

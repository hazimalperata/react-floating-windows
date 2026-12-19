import { StrictMode, useEffect, useState, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { page, userEvent } from "vitest/browser";
import { describe, expect, test, vi } from "vitest";
import { Window, useWindow, useWindows } from "../../src";
import type { Stage } from "../../src";
import { useManagerContext } from "../../src/react/context";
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

  test("the frame is registered in the manager's frames map and removed with it", async () => {
    const held: { frames?: Map<string, HTMLElement> } = {};
    function Spy() {
      const { frames } = useManagerContext("spy");
      useEffect(() => {
        held.frames = frames;
      }, [frames]);
      return null;
    }
    const { rerender } = await renderDesktop(
      <>
        <Spy />
        <Notes />
      </>,
    );
    expect(held.frames?.get("a")).toBe(requireFrame("a"));
    await rerender(<Spy />);
    expect(held.frames?.has("a")).toBe(false);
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

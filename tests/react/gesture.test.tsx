import { Profiler, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cdp, commands, userEvent } from "vitest/browser";
import { describe, expect, test, vi } from "vitest";
import { Window, WindowManager, createWindowManager, useWindow } from "../../src";
import type { ResizeDirection } from "../../src";
import {
  failOnConsoleError,
  flushFrame,
  pointer,
  renderApp,
  renderDesktop,
  trackDocumentListeners,
} from "./helpers";

failOnConsoleError();

const DIRECTIONS: ResizeDirection[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

const frameOf = () => {
  const frame = document.querySelector<HTMLElement>('[data-window="a"]');
  if (frame === null) throw new Error("no frame");
  return frame;
};
const bar = () => {
  const node = document.querySelector<HTMLElement>('[data-testid="bar"]');
  if (node === null) throw new Error("no title bar");
  return node;
};
const handle = (direction: ResizeDirection) => {
  const node = document.querySelector<HTMLElement>(`[data-direction="${direction}"]`);
  if (node === null) throw new Error(`no ${direction} handle`);
  return node;
};
const centre = (element: Element) => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** The frame's box in the boundary's own coordinates. */
function boxIn(boundary: HTMLElement) {
  const at = boundary.getBoundingClientRect();
  const box = frameOf().getBoundingClientRect();
  return {
    x: Math.round(box.left - at.left),
    y: Math.round(box.top - at.top),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
}

type Extra = Partial<React.ComponentProps<typeof Window.Root>> & { children?: ReactNode };

/** Window `a` at 100, 100, 300 x 200, a 30 px title bar with a close button, and all handles. */
function Desk({ children, ...props }: Extra) {
  return (
    <Window.Root
      id="a"
      defaultOpen
      defaultPosition={{ x: 100, y: 100 }}
      defaultSize={{ width: 300, height: 200 }}
      {...props}
    >
      <Window.Frame>
        <Window.TitleBar data-testid="bar" style={{ height: 30 }}>
          <Window.Title data-testid="title">Notes</Window.Title>
          <Window.Close data-testid="close" />
        </Window.TitleBar>
        {children}
        {DIRECTIONS.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

function Rect() {
  const { rect } = useWindow();
  return <output data-testid="rect">{`${rect.x},${rect.y},${rect.width},${rect.height}`}</output>;
}

const rectText = () => document.querySelector('[data-testid="rect"]')?.textContent;

describe("moving", () => {
  test("a pointer far beyond the left edge leaves the grabbed spot on the surface", async () => {
    const { boundary } = await renderDesktop(<Desk />);
    const p = pointer(bar(), boundary());
    // Grabbed 200 px into the 300 px wide window.
    p.down({ x: 300, y: 110 });
    p.move({ x: -500, y: 110 });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: -200, width: 300 });
    p.up();
  });

  test("a drag by the title bar moves the frame live and commits on up", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: 120, y: 130 });
    p.up();
    await vi.waitFor(() => expect(rectText()).toBe("120,130,300,200"));
    expect(store.getSnapshot().gesture).toBeNull();
  });

  test("a drag may leave the area below, and the title bar stays reachable", async () => {
    const { boundary } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 150, y: 500 });
    await flushFrame();
    p.move({ x: 150, y: 900 });
    await flushFrame();
    p.up();
    await vi.waitFor(() => expect(rectText()).toBe("100,568,300,200"));
  });

  test("a move of 2 px starts nothing, a move of 4 px sets data-dragging, up clears it", async () => {
    const { boundary, store } = await renderDesktop(<Desk />);
    const surface = boundary();
    const p = pointer(bar(), surface);
    p.down({ x: 150, y: 110 });
    p.move({ x: 152, y: 110 });
    await flushFrame();
    expect(frameOf().hasAttribute("data-dragging")).toBe(false);
    expect(store.getSnapshot().gesture).toBeNull();
    expect(boxIn(surface)).toMatchObject({ x: 100, y: 100 });

    p.move({ x: 154, y: 110 });
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-dragging")).toBe(true));
    expect(surface.hasAttribute("data-dragging")).toBe(true);
    p.up();
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-dragging")).toBe(false));
    expect(surface.hasAttribute("data-dragging")).toBe(false);
  });

  test.each(["touch", "pen"] as const)("the same drag works with %s", async (pointerType) => {
    const { boundary } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110, pointerType });
    p.move({ x: 170, y: 140 });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: 120, y: 130 });
    p.up();
    await vi.waitFor(() => expect(rectText()).toBe("120,130,300,200"));
  });

  test("a second pointer and the right button start nothing", async () => {
    const { boundary, store } = await renderDesktop(<Desk />);
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110, isPrimary: false });
    p.move({ x: 190, y: 150 });
    await flushFrame();
    p.up();
    const q = pointer(bar(), boundary());
    q.down({ x: 150, y: 110, button: 2 });
    q.move({ x: 190, y: 150 });
    await flushFrame();
    q.up();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
    expect(store.getSnapshot().gesture).toBeNull();
    expect(document.documentElement.style.userSelect).toBe("");
  });

  test("a press on a button in the bar or on data-no-drag starts nothing; the click still works", async () => {
    const { boundary, store } = await renderDesktop(<Desk />);
    const closeButton = document.querySelector<HTMLElement>('[data-testid="close"]');
    if (closeButton === null) throw new Error("no close button");
    const p = pointer(closeButton, boundary());
    const at = centre(closeButton);
    p.down({ x: at.x, y: at.y });
    p.move({ x: at.x + 40, y: at.y + 40 });
    await flushFrame();
    p.up();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
    expect(store.getSnapshot().gesture).toBeNull();
    await userEvent.click(closeButton);
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.open).toBe(false));
  });

  test("a label and the elements with a control role inside the handle start nothing", async () => {
    const roles = [
      "button",
      "checkbox",
      "switch",
      "slider",
      "tab",
      "menuitem",
      "option",
      "radio",
      "combobox",
      "textbox",
      "link",
    ];
    const { boundary, store } = await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 600, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar" style={{ height: 30, display: "flex", gap: 2 }}>
            <label data-testid="control-label">
              <span data-testid="control-label-text">Name</span>
            </label>
            {roles.map((role) => (
              <span key={role} role={role} data-testid={`control-${role}`}>
                {role.slice(0, 3)}
              </span>
            ))}
          </Window.TitleBar>
        </Window.Frame>
      </Window.Root>,
    );
    for (const testId of ["control-label-text", ...roles.map((role) => `control-${role}`)]) {
      const target = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
      if (target === null) throw new Error(`no ${testId}`);
      const p = pointer(target, boundary());
      const at = centre(target);
      p.down({ x: at.x, y: at.y });
      p.move({ x: at.x + 40, y: at.y + 40 });
      await flushFrame();
      p.up();
      expect(store.getSnapshot().gesture, testId).toBeNull();
      expect(boxIn(boundary()), testId).toMatchObject({ x: 100, y: 100 });
    }
  });

  test("a handle that itself is a control (a title bar with role=button, a handle rendered as a button) still drags", async () => {
    const { boundary, store } = await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar role="button" data-testid="bar" style={{ height: 30 }}>
            <span data-testid="bar-text">Notes</span>
          </Window.TitleBar>
          <Window.DragHandle
            data-testid="grip"
            style={{ height: 30, width: 100 }}
            render={<button type="button" />}
          />
        </Window.Frame>
      </Window.Root>,
    );
    for (const testId of ["bar", "bar-text", "grip"]) {
      const target = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
      const before = boxIn(boundary());
      const p = pointer(target, boundary());
      const at = centre(target);
      p.down(at);
      p.move({ x: at.x + 40, y: at.y + 30 });
      await flushFrame();
      p.up();
      await vi.waitFor(() => expect(store.getSnapshot().gesture, testId).toBeNull());
      expect(boxIn(boundary()), testId).toMatchObject({ x: before.x + 40, y: before.y + 30 });
    }
  });

  test("an element marked data-no-drag inside the handle starts nothing", async () => {
    const { boundary, store } = await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar" style={{ height: 30 }}>
            <span data-no-drag data-testid="skip">
              skip
            </span>
          </Window.TitleBar>
        </Window.Frame>
      </Window.Root>,
    );
    const skip = document.querySelector<HTMLElement>('[data-testid="skip"]');
    if (skip === null) throw new Error("no skip");
    const p = pointer(skip, boundary());
    const at = centre(skip);
    p.down({ x: at.x, y: at.y });
    p.move({ x: at.x + 40, y: at.y + 40 });
    await flushFrame();
    p.up();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
    expect(store.getSnapshot().gesture).toBeNull();
  });

  test("cancel after a move returns the frame to where it was", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 190, y: 160 });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: 140, y: 150 });
    p.cancel();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
    expect(store.getSnapshot().gesture).toBeNull();
    expect(rectText()).toBe("100,100,300,200");
  });

  test("Escape during a drag cancels it, and nothing else sees that key press", async () => {
    const onReactKey = vi.fn();
    const onBodyKey = vi.fn();
    document.body.addEventListener("keydown", onBodyKey);
    try {
      const { boundary, store } = await renderDesktop(
        <div onKeyDown={onReactKey}>
          <Desk closeOnEscape />
        </div>,
      );
      const p = pointer(bar(), boundary());
      p.down({ x: 150, y: 110 });
      p.move({ x: 190, y: 160 });
      await flushFrame();
      // Another key during the drag is left alone.
      const other = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
      frameOf().dispatchEvent(other);
      expect(other.defaultPrevented).toBe(false);
      expect(onBodyKey).toHaveBeenCalledTimes(1);
      expect(onReactKey).toHaveBeenCalledTimes(1);
      expect(store.getSnapshot().gesture).not.toBeNull();

      const escape = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      frameOf().dispatchEvent(escape);
      expect(escape.defaultPrevented).toBe(true);
      expect(onBodyKey).toHaveBeenCalledTimes(1);
      expect(onReactKey).toHaveBeenCalledTimes(1);
      expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
      expect(store.getSnapshot().gesture).toBeNull();
      expect(store.getSnapshot().windows.a?.open).toBe(true);
      // Later events of the same pointer do nothing.
      p.move({ x: 300, y: 300 });
      await flushFrame();
      p.up();
      expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
      // Escape with no gesture is left alone.
      const idle = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      frameOf().dispatchEvent(idle);
      expect(idle.defaultPrevented).toBe(false);
      expect(onBodyKey).toHaveBeenCalledTimes(2);
    } finally {
      document.body.removeEventListener("keydown", onBodyKey);
    }
  });
  test("losing capture without an up commits the window where it is", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    p.lostCapture();
    await vi.waitFor(() => expect(rectText()).toBe("120,130,300,200"));
    expect(store.getSnapshot().gesture).toBeNull();
    expect(document.documentElement.style.userSelect).toBe("");
  });

  test("an ancestor scale of 0.5 moves the window by the window's own pixels", async () => {
    const store = createWindowManager();
    await renderApp(
      <div style={{ transform: "scale(0.5)", transformOrigin: "0 0", width: 800, height: 600 }}>
        <WindowManager.Root manager={store}>
          <WindowManager.Boundary data-testid="boundary" style={{ width: 800, height: 600 }} />
          <Desk>
            <Rect />
          </Desk>
        </WindowManager.Root>
      </div>,
    );
    const start = centre(bar());
    const p = pointer(bar());
    p.down(start);
    p.move({ x: start.x + 50, y: start.y });
    await flushFrame();
    p.up();
    await vi.waitFor(() => expect(rectText()).toBe("200,100,300,200"));
  });

  test("a React state update per pointer move would show: no commit inside the frame between the first and last frame of a drag", async () => {
    const commits = { count: 0 };
    const { boundary } = await renderDesktop(
      <Profiler
        id="frame"
        onRender={() => {
          commits.count += 1;
        }}
      >
        <Desk />
      </Profiler>,
      { strict: false },
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-dragging")).toBe(true));
    await flushFrame();
    const during = commits.count;
    for (let i = 1; i <= 8; i++) {
      p.move({ x: 170 + i * 5, y: 140 + i * 3 });
      await flushFrame();
    }
    expect(boxIn(boundary())).toMatchObject({ x: 160, y: 154 });
    expect(commits.count).toBe(during);
    p.up();
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-dragging")).toBe(false));
    expect(commits.count).toBeGreaterThan(during);
  });
  test("user-select is none on the document during the drag and restored after", async () => {
    const root = document.documentElement;
    root.style.userSelect = "text";
    try {
      const { boundary } = await renderDesktop(<Desk />);
      const p = pointer(bar(), boundary());
      p.down({ x: 150, y: 110 });
      expect(root.style.userSelect).toBe("text");
      p.move({ x: 170, y: 140 });
      expect(root.style.userSelect).toBe("none");
      await flushFrame();
      p.up();
      expect(root.style.userSelect).toBe("text");
    } finally {
      root.style.userSelect = "";
    }
  });

  test("unmounting the root during its drag throws nothing and leaves nothing behind", async () => {
    const { boundary, store, rerender } = await renderDesktop(<Desk />);
    const surface = boundary();
    const p = pointer(bar(), surface);
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await flushFrame();
    expect(document.documentElement.style.userSelect).toBe("none");
    const thrown: unknown[] = [];
    const onError = (event: ErrorEvent) => thrown.push(event.error);
    window.addEventListener("error", onError);
    try {
      await rerender(null);
      await flushFrame();
      expect(document.documentElement.style.userSelect).toBe("");
      expect(store.getSnapshot().gesture).toBeNull();
      // A late event of the dead gesture reaches no listener.
      surface.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
      document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1 }));
      await flushFrame();
    } finally {
      window.removeEventListener("error", onError);
    }
    expect(thrown).toEqual([]);
  });

  test("unmounting only the handle during its drag cancels the gesture", async () => {
    function Toggle() {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type="button" data-testid="hide" onClick={() => setShown(false)} />
          <Window.Root
            id="a"
            defaultOpen
            defaultPosition={{ x: 100, y: 100 }}
            defaultSize={{ width: 300, height: 200 }}
          >
            <Window.Frame>
              {shown ? <Window.TitleBar data-testid="bar" style={{ height: 30 }} /> : null}
            </Window.Frame>
          </Window.Root>
        </>
      );
    }
    const { boundary, store } = await renderDesktop(<Toggle />);
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await flushFrame();
    document.querySelector<HTMLElement>('[data-testid="hide"]')?.click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid="bar"]')).toBeNull());
    expect(document.documentElement.style.userSelect).toBe("");
    expect(store.getSnapshot().gesture).toBeNull();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
  });

  test("closing the window during its drag ends the session", async () => {
    const { boundary, store } = await renderDesktop(<Desk />);
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await flushFrame();
    store.close("a");
    await flushFrame();
    expect(document.documentElement.style.userSelect).toBe("");
    expect(store.getSnapshot().gesture).toBeNull();
  });

  test("draggable={false} starts nothing", async () => {
    const { boundary, store } = await renderDesktop(<Desk draggable={false} />);
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 190, y: 160 });
    await flushFrame();
    p.up();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
    expect(store.getSnapshot().gesture).toBeNull();
  });

  test("a consumer onPointerDown that prevents the default stops the gesture", async () => {
    const { boundary, store } = await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.DragHandle
            data-testid="bar"
            style={{ height: 30 }}
            onPointerDown={(event) => event.preventDefault()}
          />
        </Window.Frame>
      </Window.Root>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 190, y: 160 });
    await flushFrame();
    p.up();
    expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
    expect(store.getSnapshot().gesture).toBeNull();
  });

  test("a maximized window dragged by its title bar restores its size and follows the pointer", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    store.maximize("a");
    await vi.waitFor(() => expect(boxIn(boundary())).toMatchObject({ width: 800, height: 600 }));
    const p = pointer(bar(), boundary());
    p.down({ x: 400, y: 15 });
    p.move({ x: 420, y: 40 });
    await flushFrame();
    expect(boxIn(boundary())).toEqual({ x: 270, y: 25, width: 300, height: 200 });
    p.up();
    await vi.waitFor(() => expect(rectText()).toBe("270,25,300,200"));
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
  });

  test("losing capture on a child of the handle does not end the drag; on the handle it does", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const title = document.querySelector<HTMLElement>('[data-testid="title"]');
    if (title === null) throw new Error("no title");
    const at = centre(title);
    const p = pointer(title);
    p.down(at);
    p.move({ x: at.x + 20, y: at.y + 30 });
    await flushFrame();
    p.lostCapture(title);
    expect(store.getSnapshot().gesture).not.toBeNull();
    p.move({ x: at.x + 30, y: at.y + 30 });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: 130, y: 130 });
    p.lostCapture(bar());
    expect(store.getSnapshot().gesture).toBeNull();
    await vi.waitFor(() => expect(rectText()).toBe("130,130,300,200"));
  });

  test("a plain click on a child with its own click handler is not retargeted", async () => {
    const onClick = vi.fn();
    await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar" style={{ height: 30 }}>
            <Window.Title data-testid="title" onClick={onClick}>
              Notes
            </Window.Title>
          </Window.TitleBar>
        </Window.Frame>
      </Window.Root>,
    );
    await userEvent.click(document.querySelector<HTMLElement>('[data-testid="title"]') ?? bar());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("a new press ends a session whose release never came, committing it where it stopped", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const spy = trackDocumentListeners();
    try {
      const p = pointer(bar(), boundary());
      p.down({ x: 150, y: 110 });
      p.move({ x: 170, y: 140 });
      await flushFrame();
      // No up. A second press on the handle, which now sits at 120, 130.
      p.down({ x: 200, y: 140 });
      await vi.waitFor(() => expect(rectText()).toBe("120,130,300,200"));
      expect(store.getSnapshot().gesture).toBeNull();
      p.move({ x: 230, y: 150 });
      await flushFrame();
      expect(boxIn(boundary())).toMatchObject({ x: 150, y: 140 });
      p.up();
      await vi.waitFor(() => expect(rectText()).toBe("150,140,300,200"));
      expect(document.documentElement.style.userSelect).toBe("");
      spy.balanced();
    } finally {
      spy.restore();
    }
  });

  test("a lostpointercapture the browser delivers after a new press does not kill the new drag", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const spy = trackDocumentListeners();
    try {
      const p = pointer(bar(), boundary());
      p.down({ x: 150, y: 110 });
      p.move({ x: 170, y: 140 });
      await flushFrame();
      // No up. The press commits the old session, which releases its capture; the browser
      // reports that loss before the next pointer event, that is, after the new listeners exist.
      p.down({ x: 200, y: 140 });
      await vi.waitFor(() => expect(rectText()).toBe("120,130,300,200"));
      p.lostCapture(bar());
      p.move({ x: 230, y: 150 });
      await flushFrame();
      expect(store.getSnapshot().gesture).not.toBeNull();
      expect(boxIn(boundary())).toMatchObject({ x: 150, y: 140 });
      p.up();
      await vi.waitFor(() => expect(rectText()).toBe("150,140,300,200"));
      expect(document.documentElement.style.userSelect).toBe("");
      spy.balanced();
    } finally {
      spy.restore();
    }
  });

  // Not specified behaviour: a store-level end of a stale gesture may change it after 1.0, and
  // this test is then updated, not read as a regression.
  test("documents a known limitation: after a lost up on one window, a drag on another is refused until that gesture ends, then works", async () => {
    const twoWindows = ["a", "b"].map((name, index) => (
      <Window.Root
        key={name}
        id={name}
        defaultOpen
        defaultPosition={{ x: 20 + index * 400, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid={`bar-${name}`} style={{ height: 30 }} />
        </Window.Frame>
      </Window.Root>
    ));
    const { boundary, store } = await renderDesktop(<>{twoWindows}</>);
    const barOf = (name: string) => {
      const node = document.querySelector<HTMLElement>(`[data-testid="bar-${name}"]`);
      if (node === null) throw new Error(`no bar ${name}`);
      return node;
    };
    const spy = trackDocumentListeners();
    try {
      const a = pointer(barOf("a"), boundary());
      a.down({ x: 100, y: 110 });
      a.move({ x: 120, y: 140 });
      await flushFrame();
      expect(store.getSnapshot().gesture?.id).toBe("a");
      // A's release never came. Press and drag on B: the store refuses B while A is open.
      const b = pointer(barOf("b"), boundary());
      b.down({ x: 500, y: 110 });
      b.move({ x: 540, y: 150 });
      await flushFrame();
      expect(store.getSnapshot().gesture?.id).toBe("a");
      expect(store.getSnapshot().windows.b?.rect).toMatchObject({ x: 420, y: 100 });
      // A is still the running gesture and follows the pointer wherever it goes; the next
      // release commits it there, and nothing is left over.
      b.up();
      expect(store.getSnapshot().gesture).toBeNull();
      expect(store.getSnapshot().windows.a?.rect).toMatchObject({ x: 460, y: 140 });
      expect(document.documentElement.style.userSelect).toBe("");
      spy.balanced();

      // A drag on B now works.
      b.down({ x: 500, y: 110 });
      b.move({ x: 540, y: 150 });
      await flushFrame();
      expect(store.getSnapshot().gesture?.id).toBe("b");
      b.up();
      expect(store.getSnapshot().windows.b?.rect).toMatchObject({ x: 460, y: 140 });
      expect(store.getSnapshot().gesture).toBeNull();
    } finally {
      spy.restore();
    }
  });

  test("a mouse move with no button down ends the session, started or not", async () => {
    const { boundary, store } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await flushFrame();
    p.move({ x: 300, y: 300, buttons: 0 });
    expect(store.getSnapshot().gesture).toBeNull();
    await vi.waitFor(() => expect(rectText()).toBe("120,130,300,200"));
    expect(document.documentElement.style.userSelect).toBe("");

    // Before the threshold: nothing started, and a later move starts nothing either.
    const q = pointer(bar(), boundary());
    q.down({ x: 200, y: 140 });
    q.move({ x: 201, y: 140, buttons: 0 });
    q.move({ x: 260, y: 200 });
    await flushFrame();
    expect(store.getSnapshot().gesture).toBeNull();
    expect(boxIn(boundary())).toMatchObject({ x: 120, y: 130 });
  });

  test("an svg inside a button in the title bar starts nothing", async () => {
    const { boundary, store } = await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar2" style={{ height: 30 }}>
            <button type="button">
              <svg width="20" height="20" data-testid="svg">
                <path d="M0 0L20 20" stroke="black" />
              </svg>
            </button>
          </Window.TitleBar>
        </Window.Frame>
      </Window.Root>,
    );
    const tries: Element[] = [document.querySelector('[data-testid="svg"] path')!];
    for (const target of tries) {
      const at = centre(target);
      const p = pointer(target, boundary());
      const box = boundary().getBoundingClientRect();
      p.down({ x: at.x - box.left, y: at.y - box.top });
      p.move({ x: at.x - box.left + 40, y: at.y - box.top + 40 });
      await flushFrame();
      p.up();
      expect(boxIn(boundary())).toMatchObject({ x: 100, y: 100 });
      expect(store.getSnapshot().gesture).toBeNull();
    }
  });

  test("a press on a control in a portal into another document starts nothing", async () => {
    const frame = document.createElement("iframe");
    frame.srcdoc = "<!doctype html><body></body>";
    const loaded = new Promise<void>((resolve) => frame.addEventListener("load", () => resolve()));
    document.body.append(frame);
    try {
      await loaded;
      const remote = frame.contentDocument;
      if (remote === null) throw new Error("no iframe document");
      const { boundary, store } = await renderDesktop(
        <Window.Root
          id="a"
          defaultOpen
          defaultPosition={{ x: 100, y: 100 }}
          defaultSize={{ width: 300, height: 200 }}
        >
          <Window.Frame>
            <Window.TitleBar data-testid="bar" style={{ height: 30 }}>
              {createPortal(
                <button type="button" data-testid="remote">
                  x
                </button>,
                remote.body,
              )}
            </Window.TitleBar>
          </Window.Frame>
        </Window.Root>,
      );
      const button = remote.querySelector<HTMLElement>('[data-testid="remote"]');
      if (button === null) throw new Error("no remote button");
      // The press happens in the other document; the moves a captured pointer sends arrive on
      // this one.
      pointer(button, boundary()).down({ x: 150, y: 110 });
      const p = pointer(bar(), boundary());
      p.move({ x: 190, y: 150 });
      await flushFrame();
      expect(store.getSnapshot().gesture).toBeNull();
      p.up();
    } finally {
      frame.remove();
    }
  });

  test("a real touch that lands on the title text drags the window (Chromium, CDP)", async ({
    skip,
  }) => {
    skip(
      !/Chrome|Chromium/.test(navigator.userAgent) || navigator.userAgent.includes("Edg"),
      "needs CDP touch input, which only Chromium has",
    );
    const { boundary } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const title = document.querySelector<HTMLElement>('[data-testid="title"]');
    if (title === null) throw new Error("no title");
    // The test runs in an iframe; CDP coordinates are those of the page that holds it.
    const holder = window.frameElement?.getBoundingClientRect();
    const scale = window.frameElement === null ? 1 : (holder?.width ?? 1) / window.innerWidth;
    const at = centre(title);
    const point = (dx: number, dy: number) => ({
      x: (holder?.left ?? 0) + (at.x + dx) * scale,
      y: (holder?.top ?? 0) + (at.y + dy) * scale,
    });
    const session = cdp();
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    try {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point(0, 0)],
      });
      for (let step = 1; step <= 6; step++) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [point(step * 10, step * 5)],
        });
        await flushFrame();
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await vi.waitFor(() => expect(rectText()).toBe("160,130,300,200"));
      expect(boundary().getBoundingClientRect().width).toBeGreaterThan(0);
    } finally {
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    }
  });

  test("the real mouse drags a window (Chromium)", async ({ skip }) => {
    // Playwright's mouse is the only way to send trusted pointer events; WebKit and Firefox
    // route them differently enough that the same drag is covered by the dispatched events.
    const name = navigator.userAgent.includes("Firefox")
      ? "firefox"
      : /Chrome|Chromium/.test(navigator.userAgent)
        ? "chromium"
        : "webkit";
    skip(name !== "chromium", "real mouse drag runs on Chromium only");
    const { boundary } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    await userEvent.dragAndDrop(bar(), boundary(), {
      sourcePosition: { x: 50, y: 10 },
      targetPosition: { x: 220, y: 160 },
    });
    await vi.waitFor(() => expect(rectText()).toBe("170,150,300,200"));
  });
});

describe("linked resizing of snapped halves", () => {
  const frameById = (id: string) => {
    const node = document.querySelector<HTMLElement>(`[data-window="${id}"]`);
    if (node === null) throw new Error(`no frame ${id}`);
    return node;
  };
  const variable = (id: string, name: string) => frameById(id).style.getPropertyValue(name);

  /** `a` (with handles) and a plain `b`, snapped to the left and right halves. */
  async function snappedPair(wrap: (pair: ReactNode) => ReactNode = (pair) => pair, strict = true) {
    const scene = await renderDesktop(
      wrap(
        <>
          <Desk />
          <Window.Root
            id="b"
            defaultOpen
            defaultPosition={{ x: 450, y: 50 }}
            defaultSize={{ width: 200, height: 200 }}
          >
            <Window.Frame aria-label="b" />
          </Window.Root>
        </>,
      ),
      { strict },
    );
    scene.store.snap("a", "left");
    scene.store.snap("b", "right");
    await vi.waitFor(() => {
      expect(variable("a", "--window-width")).toBe("400px");
      expect(variable("b", "--window-x")).toBe("400px");
    });
    return scene;
  }

  test("dragging the line between two snapped halves resizes both", async () => {
    const { store } = await snappedPair();
    const start = centre(handle("right"));
    const p = pointer(handle("right"));
    p.down(start);
    p.move({ x: start.x + 40, y: start.y });
    await flushFrame();
    p.move({ x: start.x + 80, y: start.y });
    await flushFrame();
    expect(variable("a", "--window-width")).toBe("480px");
    expect(variable("b", "--window-x")).toBe("480px");
    expect(variable("b", "--window-width")).toBe("320px");
    p.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    const { windows, zoneSplit } = store.getSnapshot();
    expect(windows.a).toMatchObject({
      rect: { x: 0, y: 0, width: 480, height: 600 },
      stage: "snapped",
      zone: "left",
    });
    expect(windows.b).toMatchObject({
      rect: { x: 480, y: 0, width: 320, height: 600 },
      stage: "snapped",
      zone: "right",
    });
    expect(zoneSplit.x).toBeCloseTo(0.6, 10);
    expect(variable("a", "--window-width")).toBe("480px");
    expect(variable("b", "--window-x")).toBe("480px");
  });

  test("a linked resize commits nothing between its first and last frame, and does after the release", async () => {
    const commits = { count: 0 };
    await snappedPair(
      (pair) => (
        <Profiler
          id="pair"
          onRender={() => {
            commits.count += 1;
          }}
        >
          {pair}
        </Profiler>
      ),
      false,
    );
    const start = centre(handle("right"));
    const p = pointer(handle("right"));
    p.down(start);
    p.move({ x: start.x + 20, y: start.y });
    await vi.waitFor(() => expect(frameById("a").hasAttribute("data-resizing")).toBe(true));
    await flushFrame();
    const during = commits.count;
    const neighbourAt = variable("b", "--window-x");
    for (let i = 1; i <= 8; i++) {
      p.move({ x: start.x + 20 + i * 5, y: start.y });
      await flushFrame();
    }
    // The neighbour moved, through its live rectangle, and nothing rendered for it.
    expect(variable("b", "--window-x")).not.toBe(neighbourAt);
    expect(variable("b", "--window-x")).toBe("460px");
    expect(commits.count).toBe(during);
    p.up();
    await vi.waitFor(() => expect(frameById("a").hasAttribute("data-resizing")).toBe(false));
    expect(commits.count).toBeGreaterThan(during);
  });

  test("Escape during the linked resize puts both halves and the line back", async () => {
    const { store } = await snappedPair();
    const start = centre(handle("right"));
    const p = pointer(handle("right"));
    p.down(start);
    p.move({ x: start.x + 80, y: start.y });
    await flushFrame();
    expect(variable("b", "--window-x")).toBe("480px");
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    frameById("a").dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(store.getSnapshot().gesture).toBeNull();
    expect(variable("a", "--window-width")).toBe("400px");
    expect(variable("b", "--window-x")).toBe("400px");
    expect(variable("b", "--window-width")).toBe("400px");
    expect(store.getSnapshot().windows.a?.rect).toEqual({ x: 0, y: 0, width: 400, height: 600 });
    expect(store.getSnapshot().windows.b?.rect).toEqual({ x: 400, y: 0, width: 400, height: 600 });
    expect(store.getSnapshot().zoneSplit.x).toBe(0.5);
    // The rest of the dead gesture does nothing.
    p.move({ x: start.x + 120, y: start.y });
    await flushFrame();
    p.up();
    expect(variable("a", "--window-width")).toBe("400px");
    expect(store.getSnapshot().zoneSplit.x).toBe(0.5);
  });

  test("a lone snapped half moves the line and stays snapped with the defaults", async () => {
    const { store } = await renderDesktop(<Desk />);
    store.snap("a", "left");
    await vi.waitFor(() =>
      expect(frameOf().style.getPropertyValue("--window-width")).toBe("400px"),
    );
    const start = centre(handle("right"));
    const p = pointer(handle("right"));
    p.down(start);
    p.move({ x: start.x + 40, y: start.y });
    await flushFrame();
    expect(frameOf().style.getPropertyValue("--window-width")).toBe("440px");
    p.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    expect(store.getSnapshot().windows.a).toMatchObject({ stage: "snapped", zone: "left" });
    expect(frameOf().style.getPropertyValue("--window-width")).toBe("440px");
    expect(store.getSnapshot().zoneSplit.x).toBeCloseTo(0.55, 10);
  });
});

describe("a native drag does not take the pointer away", () => {
  const IMAGE = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="teal"/></svg>',
  )}`;

  /** A point of the test frame in the coordinates of the page that holds it (Playwright's). */
  const toPage = (point: { x: number; y: number }) => {
    const holder = window.frameElement?.getBoundingClientRect();
    const scale = window.frameElement === null ? 1 : (holder?.width ?? 1) / window.innerWidth;
    return { x: (holder?.left ?? 0) + point.x * scale, y: (holder?.top ?? 0) + point.y * scale };
  };

  function IconWindow() {
    return (
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar
            data-testid="bar"
            style={{ height: 30, display: "flex", alignItems: "center", gap: 4 }}
          >
            <img data-testid="icon" src={IMAGE} alt="" width={24} height={24} />
            <Window.Title data-testid="title">Notes</Window.Title>
          </Window.TitleBar>
          <Rect />
        </Window.Frame>
      </Window.Root>
    );
  }

  test("a real drag that starts on an image in the title bar moves the window the whole way", async () => {
    await renderDesktop(<IconWindow />);
    const icon = document.querySelector<HTMLImageElement>('[data-testid="icon"]');
    if (icon === null) throw new Error("no icon");
    await icon.decode();
    const at = centre(icon);
    await commands.mouseDrag(toPage(at), toPage({ x: at.x + 120, y: at.y + 80 }), 60);
    await vi.waitFor(() => expect(rectText()).toBe("220,180,300,200"));
  });

  test("a real drag from title text that a double click selected moves the window the whole way", async () => {
    const { store } = await renderDesktop(<IconWindow />);
    const title = document.querySelector<HTMLElement>('[data-testid="title"]');
    if (title === null) throw new Error("no title");
    // The double click selects the word, and maximizes the window; back to normal, from code,
    // so the selection stays.
    await userEvent.dblClick(title);
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("maximized"));
    store.restore("a");
    await vi.waitFor(() => expect(rectText()).toBe("100,100,300,200"));
    expect(document.getSelection()?.toString()).toContain("Notes");
    const at = centre(title);
    await commands.mouseDrag(toPage(at), toPage({ x: at.x + 120, y: at.y + 80 }), 60);
    await vi.waitFor(() => expect(rectText()).toBe("220,180,300,200"));
  });

  test("dragstart is prevented on the handles, after the consumer's own handler, which can prevent it first", async () => {
    const onBar = vi.fn();
    const onHandle = vi.fn((event: React.DragEvent) => event.preventDefault());
    await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar" style={{ height: 30 }} onDragStart={onBar} />
          <Window.DragHandle data-testid="grip" onDragStart={onHandle} />
          <Window.ResizeHandle direction="right" />
        </Window.Frame>
      </Window.Root>,
    );
    const dragStart = (element: Element) => {
      const event = new DragEvent("dragstart", { bubbles: true, cancelable: true });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(dragStart(bar())).toBe(true);
    expect(onBar).toHaveBeenCalledTimes(1);
    expect(dragStart(document.querySelector('[data-testid="grip"]') ?? bar())).toBe(true);
    expect(onHandle).toHaveBeenCalledTimes(1);
    expect(dragStart(handle("right"))).toBe(true);
  });

  test("dragstart on what the title bar does not drag from (data-no-drag, a link, a field) is left to the browser", async () => {
    await renderDesktop(
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 400, height: 200 }}
      >
        <Window.Frame>
          <Window.TitleBar data-testid="bar" style={{ height: 30, display: "flex", gap: 4 }}>
            {/* A tab of a strip reordered with native drag and drop. */}
            <span data-no-drag draggable="true" data-testid="tab">
              <span data-testid="tab-text">Tab</span>
            </span>
            <a href="#notes" data-testid="link">
              Notes
            </a>
            <input data-testid="field" aria-label="Field" defaultValue="text" />
            <img data-testid="picture" alt="" src={IMAGE} width={16} height={16} />
          </Window.TitleBar>
        </Window.Frame>
      </Window.Root>,
    );
    const dragStart = (testId: string) => {
      const event = new DragEvent("dragstart", { bubbles: true, cancelable: true });
      document.querySelector(`[data-testid="${testId}"]`)?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(dragStart("tab")).toBe(false);
    expect(dragStart("tab-text")).toBe(false);
    expect(dragStart("link")).toBe(false);
    expect(dragStart("field")).toBe(false);
    expect(dragStart("picture")).toBe(true);
    expect(dragStart("bar")).toBe(true);
  });
});

/** A window whose title bar can be removed, to unmount the handle alone. */
function Toggle() {
  const [shown, setShown] = useState(true);
  return (
    <>
      <button type="button" data-testid="hide" onClick={() => setShown(false)} />
      <Window.Root
        id="a"
        defaultOpen
        defaultPosition={{ x: 100, y: 100 }}
        defaultSize={{ width: 300, height: 200 }}
      >
        <Window.Frame>
          {shown ? <Window.TitleBar data-testid="bar" style={{ height: 30 }} /> : null}
        </Window.Frame>
      </Window.Root>
    </>
  );
}

describe("a session leaves no document listener and no user-select behind", () => {
  type Scene = {
    p: ReturnType<typeof pointer>;
    boundary: HTMLElement;
    store: ReturnType<typeof createWindowManager>;
    rerender: (next: ReactNode) => Promise<unknown>;
    unmount: () => unknown;
  };
  const endings: Record<string, (scene: Scene) => Promise<void> | void> = {
    up: ({ p }) => {
      p.up();
    },
    cancel: ({ p }) => {
      p.cancel();
    },
    Escape: () => {
      frameOf().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    },
    "lost capture": ({ p }) => {
      p.lostCapture(bar());
    },
    "unmount of the handle": async () => {
      document.querySelector<HTMLElement>('[data-testid="hide"]')?.click();
      await vi.waitFor(() => expect(document.querySelector('[data-testid="bar"]')).toBeNull());
    },
    "unmount of the window root": async ({ rerender }) => {
      await rerender(null);
    },
    "unmount of the manager": async ({ unmount }) => {
      await unmount();
    },
    "the window closed by the store": ({ store }) => {
      store.close("a");
    },
    "a new press after a missed release": ({ p }) => {
      p.down({ x: 200, y: 140 });
      p.up();
    },
    "a mouse move with no button": ({ p }) => {
      p.move({ x: 300, y: 300, buttons: 0 });
    },
  };

  test.each(Object.keys(endings))("%s", async (name) => {
    const { boundary, store, rerender, screen } = await renderDesktop(<Toggle />);
    const spy = trackDocumentListeners();
    try {
      const p = pointer(bar(), boundary());
      p.down({ x: 150, y: 110 });
      p.move({ x: 170, y: 140 });
      await flushFrame();
      expect(store.getSnapshot().gesture).not.toBeNull();
      const end = endings[name];
      if (end === undefined) throw new Error(name);
      await end({
        p,
        boundary: boundary(),
        store,
        rerender,
        unmount: () => screen.unmount(),
      });
      await flushFrame();
      spy.balanced();
      expect(document.documentElement.style.userSelect).toBe("");
      expect(store.getSnapshot().gesture).toBeNull();
    } finally {
      spy.restore();
    }
  });
});

describe("resizing", () => {
  test("eight handles render with their direction, aria-hidden and cursor", async () => {
    await renderDesktop(<Desk />);
    const cursors: Record<ResizeDirection, string> = {
      top: "ns-resize",
      bottom: "ns-resize",
      left: "ew-resize",
      right: "ew-resize",
      "top-left": "nwse-resize",
      "bottom-right": "nwse-resize",
      "top-right": "nesw-resize",
      "bottom-left": "nesw-resize",
    };
    expect(document.querySelectorAll("[data-direction]")).toHaveLength(8);
    for (const direction of DIRECTIONS) {
      const node = handle(direction);
      expect(node.getAttribute("aria-hidden")).toBe("true");
      expect(getComputedStyle(node).cursor).toBe(cursors[direction]);
    }
  });

  test("cursor is a default a consumer's style can replace; position, touch-action and placement are locked", async () => {
    await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame>
          <Window.ResizeHandle
            direction="right"
            data-testid="h"
            style={{ cursor: "crosshair", position: "static", touchAction: "auto", right: 50 }}
          />
        </Window.Frame>
      </Window.Root>,
    );
    const style = getComputedStyle(handle("right"));
    expect(style.cursor).toBe("crosshair");
    expect(style.position).toBe("absolute");
    expect(style.touchAction).toBe("none");
    expect(handle("right").style.right).toBe("-4px");
  });

  test("dragging the right handle by 50 px makes the frame 350 wide", async () => {
    const { boundary } = await renderDesktop(
      <Desk>
        <Rect />
      </Desk>,
    );
    const start = centre(handle("right"));
    const p = pointer(handle("right"));
    p.down(start);
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-resizing")).toBe(true));
    p.move({ x: start.x + 50, y: start.y });
    await flushFrame();
    expect(boxIn(boundary())).toEqual({ x: 100, y: 100, width: 350, height: 200 });
    p.up();
    await vi.waitFor(() => expect(rectText()).toBe("100,100,350,200"));
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-resizing")).toBe(false));
  });

  test("dragging top-left by -20, -30 gives the box 80, 70, 320 x 230", async () => {
    const { boundary } = await renderDesktop(<Desk />);
    const start = centre(handle("top-left"));
    const p = pointer(handle("top-left"));
    p.down(start);
    p.move({ x: start.x - 20, y: start.y - 30 });
    await flushFrame();
    expect(boxIn(boundary())).toEqual({ x: 80, y: 70, width: 320, height: 230 });
    p.up();
  });

  test("dragging left far past the boundary stops at x 0", async () => {
    const { boundary } = await renderDesktop(<Desk />);
    const start = centre(handle("left"));
    const p = pointer(handle("left"));
    p.down(start);
    p.move({ x: start.x - 900, y: start.y });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: 0, width: 400 });
    p.up();
  });

  test("dragging below minSize stops at the minimum with the opposite edge still", async () => {
    const { boundary } = await renderDesktop(<Desk minSize={{ width: 100, height: 80 }} />);
    const start = centre(handle("left"));
    const p = pointer(handle("left"));
    p.down(start);
    p.move({ x: start.x + 400, y: start.y });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ x: 300, width: 100 });
    p.up();
    const top = centre(handle("top"));
    const q = pointer(handle("top"));
    q.down(top);
    q.move({ x: top.x, y: top.y + 400 });
    await flushFrame();
    expect(boxIn(boundary())).toMatchObject({ y: 220, height: 80 });
    q.up();
  });

  test("resizable={false} renders no handles, and neither does a maximized window", async () => {
    const first = await renderDesktop(<Desk resizable={false} />);
    expect(document.querySelectorAll("[data-direction]")).toHaveLength(0);
    await first.screen.unmount();

    const { store } = await renderDesktop(<Desk />);
    expect(document.querySelectorAll("[data-direction]")).toHaveLength(8);
    store.maximize("a");
    await vi.waitFor(() => expect(document.querySelectorAll("[data-direction]")).toHaveLength(0));
    store.restore("a");
    await vi.waitFor(() => expect(document.querySelectorAll("[data-direction]")).toHaveLength(8));
    store.minimize("a");
    await vi.waitFor(() => expect(document.querySelectorAll("[data-direction]")).toHaveLength(0));
  });

  test("a corner handle is at least 24 x 24 px, and an edge handle is 8 px thick", async () => {
    await renderDesktop(<Desk />);
    for (const direction of ["top-left", "top-right", "bottom-left", "bottom-right"] as const) {
      const box = handle(direction).getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    expect(handle("right").getBoundingClientRect().width).toBe(8);
    expect(handle("top").getBoundingClientRect().height).toBe(8);
  });

  test("a snapped window is resized by the core and released from its zone", async () => {
    const { boundary, store } = await renderDesktop(<Desk />, {
      root: { manager: createWindowManager({ snap: { linkedResize: false } }) },
    });
    store.snap("a", "left");
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("snapped"));
    expect(document.querySelectorAll("[data-direction]")).toHaveLength(8);
    const start = centre(handle("right"));
    const p = pointer(handle("right"));
    p.down(start);
    p.move({ x: start.x + 40, y: start.y });
    await flushFrame();
    p.up();
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.stage).toBe("normal"));
    expect(boxIn(boundary()).width).toBe(440);
  });
});

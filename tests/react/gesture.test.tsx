import { useEffect, useState, type ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { describe, expect, test, vi } from "vitest";
import { Window, WindowManager, createWindowManager, useWindow } from "../../src";
import type { ResizeDirection } from "../../src";
import { failOnConsoleError, flushFrame, pointer, renderApp, renderDesktop } from "./helpers";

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
          <Window.Title>Notes</Window.Title>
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
    closeButton.click();
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.open).toBe(false));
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

  test("Escape during a drag cancels it and does not close a closeOnEscape window", async () => {
    const { boundary, store } = await renderDesktop(<Desk closeOnEscape />);
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 190, y: 160 });
    await flushFrame();
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.body.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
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
    document.body.dispatchEvent(idle);
    expect(idle.defaultPrevented).toBe(false);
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

  test("rendering inside the window does not happen between the start and the end of a drag", async () => {
    const renders = { count: 0 };
    function Counter() {
      useWindow();
      // After every commit of this component, which is what a render costs.
      useEffect(() => {
        renders.count += 1;
      });
      return null;
    }
    const { boundary } = await renderDesktop(
      <Desk>
        <Counter />
      </Desk>,
      { strict: false },
    );
    const p = pointer(bar(), boundary());
    p.down({ x: 150, y: 110 });
    p.move({ x: 170, y: 140 });
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-dragging")).toBe(true));
    await flushFrame();
    const during = renders.count;
    for (let i = 1; i <= 10; i++) {
      p.move({ x: 170 + i * 5, y: 140 + i * 3 });
      await flushFrame();
    }
    expect(renders.count).toBe(during);
    p.up();
    await vi.waitFor(() => expect(frameOf().hasAttribute("data-dragging")).toBe(false));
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
    const { boundary, store } = await renderDesktop(<Desk />);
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

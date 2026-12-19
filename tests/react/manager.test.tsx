import { useEffect, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import { createWindowManager, useWindowManager, useWindows, WindowManager } from "../../src";
import type { WindowInfo, WindowManagerStore as Store } from "../../src";
import { useStoreSelector } from "../../src/react/useStoreSelector";
import { ErrorCatcher, failOnConsoleError, renderApp } from "./helpers";

const errors = failOnConsoleError();

const windowConfig = (id: string) => ({ id, size: { width: 300, height: 200 } });

/** Reports the store the nearest root provides, after every commit. */
function StoreSpy({ seen }: { seen: Store[] }) {
  const store = useWindowManager();
  useEffect(() => {
    seen.push(store);
  });
  return null;
}

describe("useWindowManager", () => {
  test("outside a root it throws an error that names the hook", async () => {
    errors.allow();
    const caught: Error[] = [];
    function Probe() {
      useWindowManager();
      return null;
    }
    await renderApp(
      <ErrorCatcher onError={(error) => caught.push(error)}>
        <Probe />
      </ErrorCatcher>,
      { expectErrors: true },
    );
    expect(caught).toHaveLength(1);
    expect(caught[0]?.message).toContain("useWindowManager");
    expect(caught[0]?.message).toContain("WindowManager.Root");
  });

  test("the root creates one store and keeps it across re-renders", async () => {
    const seen: Store[] = [];
    const screen = await renderApp(
      <WindowManager.Root>
        <StoreSpy seen={seen} />
      </WindowManager.Root>,
    );
    await screen.rerender(
      <WindowManager.Root cascadeOffset={10}>
        <StoreSpy seen={seen} />
      </WindowManager.Root>,
    );
    expect(seen.length).toBeGreaterThan(1);
    expect(new Set(seen).size).toBe(1);
  });

  test("with manager given, the hook returns that store", async () => {
    const store = createWindowManager();
    const seen: Store[] = [];
    await renderApp(
      <WindowManager.Root manager={store}>
        <StoreSpy seen={seen} />
      </WindowManager.Root>,
    );
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((item) => item === store)).toBe(true);
  });
});

describe("options", () => {
  test("with manager given, the option props are ignored", async () => {
    const store = createWindowManager();
    const spy = vi.spyOn(store, "setOptions");
    const screen = await renderApp(
      <WindowManager.Root manager={store} keepInBounds="titlebar" snap={{ zones: true }} />,
    );
    await screen.rerender(
      <WindowManager.Root manager={store} keepInBounds="full" snap={{ zones: false }} />,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  test("without manager, a changed keepInBounds re-fits a registered window", async () => {
    const seen: Store[] = [];
    const tree = (keepInBounds: "full" | "titlebar") => (
      <WindowManager.Root keepInBounds={keepInBounds}>
        <StoreSpy seen={seen} />
        <WindowManager.Boundary style={{ width: 800, height: 600 }} />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree("titlebar"));
    const store = seen[0]!;
    await expect.poll(() => store.getSnapshot().bounds.width).toBe(800);
    store.register({ ...windowConfig("a"), open: true, position: { x: 0, y: 0 } });
    store.setRect("a", { x: -200, y: 0, width: 300, height: 200 });
    expect(store.getSnapshot().windows.a?.rect.x).toBe(-200);
    await screen.rerender(tree("full"));
    await expect.poll(() => store.getSnapshot().windows.a?.rect.x).toBe(0);
  });

  test("a changed snap prop reaches the store, and an equal inline object does not call it again", async () => {
    const seen: Store[] = [];
    const tree = (snap: { zones: boolean }) => (
      <WindowManager.Root snap={snap}>
        <StoreSpy seen={seen} />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree({ zones: false }));
    const store = seen[0]!;
    const spy = vi.spyOn(store, "setOptions");
    await screen.rerender(tree({ zones: false }));
    expect(spy).not.toHaveBeenCalled();
    await screen.rerender(tree({ zones: true }));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]?.snap?.zones).toBe(true);
  });
});

describe("Boundary", () => {
  test("reports its size to the store and follows resizes", async () => {
    const store = createWindowManager();
    const tree = (width: number, height: number) => (
      <WindowManager.Root manager={store}>
        <WindowManager.Boundary data-testid="b" style={{ width, height }} />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree(800, 600));
    await expect.poll(() => store.getSnapshot().bounds).toEqual({ width: 800, height: 600 });
    await screen.rerender(tree(400, 300));
    await expect.poll(() => store.getSnapshot().bounds).toEqual({ width: 400, height: 300 });
  });

  test("a border is not part of the size", async () => {
    const store = createWindowManager();
    await renderApp(
      <WindowManager.Root manager={store}>
        <WindowManager.Boundary style={{ width: 800, height: 600, border: "10px solid" }} />
      </WindowManager.Root>,
    );
    await expect.poll(() => store.getSnapshot().bounds).toEqual({ width: 800, height: 600 });
  });

  test("is marked as a surface and carries the library's inline style", async () => {
    const screen = await renderApp(
      <WindowManager.Root>
        <WindowManager.Boundary data-testid="b" />
      </WindowManager.Root>,
    );
    const element = screen.getByTestId("b").element() as HTMLElement;
    expect(element.hasAttribute("data-window-surface")).toBe(true);
    expect(element.style.position).toBe("relative");
    expect(element.style.isolation).toBe("isolate");
    expect(element.hasAttribute("data-dragging")).toBe(false);
  });

  test("hidden at mount: no bounds; shown later: the bounds arrive and windows are placed", async () => {
    const store = createWindowManager();
    store.register({ ...windowConfig("a"), open: true });
    const tree = (shown: boolean) => (
      <WindowManager.Root manager={store}>
        <WindowManager.Boundary
          style={{ display: shown ? "block" : "none", width: 500, height: 400 }}
        />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree(false));
    expect(store.getSnapshot().bounds).toEqual({ width: 0, height: 0 });
    expect(store.getSnapshot().windows.a?.placed).toBe(false);
    await screen.rerender(tree(true));
    await expect.poll(() => store.getSnapshot().windows.a?.placed).toBe(true);
    expect(store.getSnapshot().bounds).toEqual({ width: 500, height: 400 });
    const rect = store.getSnapshot().windows.a?.rect;
    expect(rect?.width).toBe(300);
    expect(rect?.height).toBe(200);
  });

  test("the surface registration is cleared on unmount, so another can take its place", async () => {
    const store = createWindowManager();
    const tree = (key: string) => (
      <WindowManager.Root manager={store}>
        <WindowManager.Boundary key={key} />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree("one"));
    await screen.rerender(tree("two"));
    expect(document.querySelectorAll("[data-window-surface]")).toHaveLength(1);
  });
});

describe("Viewport", () => {
  test("renders into document.body and reports the viewport's size", async () => {
    const store = createWindowManager();
    const screen = await renderApp(
      <WindowManager.Root manager={store}>
        <WindowManager.Viewport data-testid="v" />
      </WindowManager.Root>,
    );
    await expect.poll(() => document.querySelector("[data-testid=v]")).not.toBeNull();
    const element = document.querySelector<HTMLElement>("[data-testid=v]")!;
    expect(element.parentElement).toBe(document.body);
    expect(screen.container.contains(element)).toBe(false);
    expect(element.style.position).toBe("fixed");
    expect(element.style.pointerEvents).toBe("none");
    await expect.poll(() => store.getSnapshot().bounds.width).toBe(element.clientWidth);
    expect(store.getSnapshot().bounds.width).toBeGreaterThan(0);
    expect(store.getSnapshot().bounds.height).toBe(element.clientHeight);
  });
});

describe("surfaces", () => {
  test("two surfaces under one root throw in development", async () => {
    errors.allow();
    const caught: Error[] = [];
    await renderApp(
      <WindowManager.Root>
        <WindowManager.Boundary />
        <ErrorCatcher onError={(error) => caught.push(error)}>
          <WindowManager.Boundary />
        </ErrorCatcher>
      </WindowManager.Root>,
      { expectErrors: true },
    );
    // StrictMode runs the failing effect twice, so the boundary may report more than once.
    expect(caught.length).toBeGreaterThan(0);
    expect(caught.every((error) => /second/i.test(error.message))).toBe(true);
  });
});

describe("useWindows", () => {
  function Windows({
    onValue,
  }: {
    onValue: (value: readonly WindowInfo[]) => void;
    tick?: number;
  }) {
    const windows = useWindows();
    useEffect(() => {
      onValue(windows);
    });
    return null;
  }

  test("is stable while nothing changed and new after a window opens", async () => {
    const store = createWindowManager();
    store.register({ ...windowConfig("a"), title: "Alpha" });
    store.register({ ...windowConfig("b") });
    const values: (readonly WindowInfo[])[] = [];
    const tree = (tick: number) => (
      <WindowManager.Root manager={store}>
        <Windows tick={tick} onValue={(value) => values.push(value)} />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree(0), { strict: false });
    await screen.rerender(tree(1));
    expect(values.length).toBeGreaterThan(1);
    expect(new Set(values).size).toBe(1);
    const before = values[values.length - 1]!;
    expect(before.map((info) => info.id)).toEqual(["a", "b"]);
    expect(before[0]).toEqual({
      id: "a",
      title: "Alpha",
      isOpen: false,
      isActive: false,
      stage: "normal",
    });

    store.open("a");
    await expect.poll(() => values[values.length - 1]).not.toBe(before);
    const after = values[values.length - 1]!;
    expect(after[0]?.isOpen).toBe(true);
    expect(after[0]?.isActive).toBe(true);
    // The window that did not change keeps its object.
    expect(after[1]).toBe(before[1]);
  });
});

describe("useStoreSelector", () => {
  test("does not re-render when an unrelated part of the state changes", async () => {
    const store = createWindowManager();
    store.register({ ...windowConfig("a") });
    let renders = 0;
    const select = (state: { bounds: { width: number } }) => state.bounds.width;
    function Width({ onRender }: { onRender: () => void }) {
      const width = useStoreSelector(store, select);
      useEffect(() => {
        onRender();
      });
      return <span data-testid="w">{width}</span>;
    }
    const screen = await renderApp(
      <Frame>
        <Width
          onRender={() => {
            renders++;
          }}
        />
      </Frame>,
      { strict: false },
    );
    const initial = renders;
    store.open("a"); // changes `windows` and `activeId`, not the width
    store.activate("a");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(renders).toBe(initial);
    store.setBounds({ width: 640, height: 480 });
    await expect.element(screen.getByTestId("w")).toHaveTextContent("640");
    expect(renders).toBe(initial + 1);
  });
});

function Frame({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}

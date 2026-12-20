import {
  StrictMode,
  memo,
  useEffect,
  useLayoutEffect,
  type CSSProperties,
  type ReactNode,
} from "react";
import { hydrateRoot } from "react-dom/client";
import { describe, expect, test, vi } from "vitest";
import {
  createWindowManager,
  useWindowManager,
  useWindows,
  Window,
  WindowManager,
} from "../../src";
import type { Labels, WindowInfo, WindowManagerStore as Store } from "../../src";
import { useManagerContext } from "../../src/react/context";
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

  test("in development, option props given with manager are warned about once per root", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const store = createWindowManager();
      const screen = await renderApp(
        <WindowManager.Root manager={store} keepInBounds="titlebar" snap={{ zones: true }} />,
      );
      await screen.rerender(
        <WindowManager.Root
          manager={store}
          keepInBounds="full"
          snap={{ zones: false }}
          grabArea={{ width: 10, height: 10 }}
          cascadeOffset={8}
        />,
      );
      expect(warn).toHaveBeenCalledTimes(1);
      const message = String(warn.mock.calls[0]?.[0]);
      expect(message).toContain("keepInBounds");
      expect(message).toContain("snap");
      expect(message).toContain("manager");
      // Without manager, nothing to say.
      warn.mockClear();
      await renderApp(<WindowManager.Root keepInBounds="titlebar" snap={{ zones: true }} />);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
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
    expect(element.style.overflow).toBe("clip");
    expect(element.hasAttribute("data-dragging")).toBe(false);
  });

  const scroll = () => {
    const page = document.scrollingElement as HTMLElement;
    return { width: page.scrollWidth, height: page.scrollHeight };
  };

  /** A window much larger than the page, with its top left corner at the boundary's last pixels. */
  async function farAway(style?: CSSProperties) {
    const store = createWindowManager();
    await renderApp(
      <WindowManager.Root manager={store}>
        <WindowManager.Boundary style={{ width: 300, height: 200, ...style }} />
        <Window.Root id="a" defaultOpen defaultSize={{ width: 3000, height: 3000 }}>
          <Window.Frame />
        </Window.Root>
      </WindowManager.Root>,
    );
    await expect.poll(() => store.getSnapshot().windows.a?.placed).toBe(true);
    const before = scroll();
    store.moveTo("a", { x: 5000, y: 5000 });
    await expect.poll(() => store.getSnapshot().windows.a?.rect.x).toBeGreaterThan(200);
    return { before, after: scroll };
  }

  test("clips what leaves it, so a window moved far away does not grow the page", async () => {
    const { before, after } = await farAway();
    expect(after()).toEqual(before);
  });

  test("lets its own style replace the clipping", async () => {
    const { before, after } = await farAway({ overflow: "visible" });
    expect(after().width).toBeGreaterThan(before.width);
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

  test("a window far past its right and bottom edge does not make the page scroll", async () => {
    const store = createWindowManager();
    await renderApp(
      <WindowManager.Root manager={store}>
        <WindowManager.Viewport />
        <Window.Root id="a" defaultOpen defaultSize={{ width: 3000, height: 3000 }}>
          <Window.Frame />
        </Window.Root>
      </WindowManager.Root>,
    );
    await expect.poll(() => store.getSnapshot().windows.a?.placed).toBe(true);
    const page = document.scrollingElement as HTMLElement;
    const before = { width: page.scrollWidth, height: page.scrollHeight };
    store.moveTo("a", { x: 5000, y: 5000 });
    await expect.poll(() => store.getSnapshot().windows.a?.rect.x).toBeGreaterThan(200);
    expect({ width: page.scrollWidth, height: page.scrollHeight }).toEqual(before);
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

describe("fix round 1", () => {
  test("a plain mount with option props notifies nobody and renders no reader again", async () => {
    let notifications = 0;
    let subscribed = false;
    const renders = vi.fn();
    function Listener() {
      const store = useWindowManager();
      // A layout effect runs before the root's own passive effects, so it hears every change
      // they make.
      useLayoutEffect(() => {
        subscribed = true;
        return store.subscribe(() => {
          notifications += 1;
        });
      }, [store]);
      return null;
    }
    function Reader() {
      renders();
      return <output>{useWindows().length}</output>;
    }
    await renderApp(
      <WindowManager.Root keepInBounds="titlebar" snap={{ zones: true }} cascadeOffset={20}>
        <Listener />
        <Reader />
      </WindowManager.Root>,
      { strict: false },
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(subscribed).toBe(true);
    expect(notifications).toBe(0);
    expect(renders).toHaveBeenCalledTimes(1);
  });

  test("the manager prop may change identity: the hook follows it, the owned store is kept", async () => {
    const first = createWindowManager();
    const second = createWindowManager();
    const seen: Store[] = [];
    const tree = (manager?: Store) => (
      <WindowManager.Root manager={manager}>
        <StoreSpy seen={seen} />
      </WindowManager.Root>
    );
    const screen = await renderApp(tree());
    const owned = seen[seen.length - 1];
    expect(owned).toBeDefined();
    await screen.rerender(tree(first));
    expect(seen[seen.length - 1]).toBe(first);
    await screen.rerender(tree(second));
    expect(seen[seen.length - 1]).toBe(second);
    await screen.rerender(tree(first));
    expect(seen[seen.length - 1]).toBe(first);
    await screen.rerender(tree());
    expect(seen[seen.length - 1]).toBe(owned);
  });

  describe("labels", () => {
    // Memoized and prop-less: it re-renders only when the context value changes.
    const renders = vi.fn();
    const latest: { labels?: Labels } = {};
    const Consumer = memo(function Consumer() {
      const { labels } = useManagerContext("Consumer");
      useEffect(() => {
        renders();
        latest.labels = labels;
      });
      return null;
    });
    const tree = (labels: Partial<Labels>) => (
      <WindowManager.Root labels={labels}>
        <Consumer />
      </WindowManager.Root>
    );
    const rect = { x: 1, y: 2, width: 3, height: 4 };

    test("an inline function label neither changes the context nor goes stale", async () => {
      renders.mockClear();
      const screen = await renderApp(
        tree({
          moved: () => "one",
        }),
        { strict: false },
      );
      expect(renders).toHaveBeenCalledTimes(1);
      const before = latest.labels;
      expect(before?.moved(rect)).toBe("one");
      await screen.rerender(tree({ moved: () => "two" }));
      await screen.rerender(tree({ moved: () => "three" }));
      expect(renders).toHaveBeenCalledTimes(1);
      expect(latest.labels).toBe(before);
      expect(before?.moved(rect)).toBe("three");
      expect(before?.resized(rect)).toBe("Resized to 3 by 4");
    });

    test("a changed string label re-renders the consumer", async () => {
      renders.mockClear();
      const screen = await renderApp(tree({ close: "Shut" }), { strict: false });
      expect(renders).toHaveBeenCalledTimes(1);
      await screen.rerender(tree({ close: "Shut" }));
      expect(renders).toHaveBeenCalledTimes(1);
      await screen.rerender(tree({ close: "Dismiss" }));
      expect(renders).toHaveBeenCalledTimes(2);
      expect(latest.labels?.close).toBe("Dismiss");
    });
  });

  describe("surfaces", () => {
    test("the viewport re-measures on a visualViewport resize", async () => {
      const store = createWindowManager();
      const spy = vi.spyOn(store, "setBounds");
      await renderApp(
        <WindowManager.Root manager={store}>
          <WindowManager.Viewport data-testid="v" />
        </WindowManager.Root>,
        { strict: false },
      );
      await expect.poll(() => store.getSnapshot().bounds.width).toBeGreaterThan(0);
      const element = document.querySelector<HTMLElement>("[data-testid=v]")!;
      expect(window.visualViewport).not.toBeNull();
      // The listener path is asserted directly: a pinch zoom cannot be driven from a test,
      // so the event is dispatched and the surface must report its current size again.
      spy.mockClear();
      window.visualViewport!.dispatchEvent(new Event("resize"));
      expect(spy).toHaveBeenCalledWith({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    });

    test("unmounting a viewport removes its visualViewport listener and observer", async () => {
      const store = createWindowManager();
      const spy = vi.spyOn(store, "setBounds");
      const screen = await renderApp(
        <WindowManager.Root manager={store}>
          <WindowManager.Viewport data-testid="v" />
        </WindowManager.Root>,
        { strict: false },
      );
      await expect.poll(() => store.getSnapshot().bounds.width).toBeGreaterThan(0);
      const node = document.querySelector<HTMLElement>("[data-testid=v]")!;
      // Keep the element alive and attached through the unmount, then change its size: a live
      // observer would report it.
      const holder = document.createElement("div");
      document.body.appendChild(holder);
      await screen.unmount();
      holder.appendChild(node);
      spy.mockClear();
      window.visualViewport!.dispatchEvent(new Event("resize"));
      node.style.width = "100px";
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(spy).not.toHaveBeenCalled();
      holder.remove();
    });

    test("unmounting a boundary disconnects its observer", async () => {
      const store = createWindowManager();
      const spy = vi.spyOn(store, "setBounds");
      const element: { current: HTMLElement | null } = { current: null };
      const screen = await renderApp(
        <WindowManager.Root manager={store}>
          <WindowManager.Boundary ref={element} style={{ width: 300, height: 200 }} />
        </WindowManager.Root>,
        { strict: false },
      );
      await expect.poll(() => store.getSnapshot().bounds.width).toBe(300);
      const node = element.current!;
      // Keep the element alive and attached through the unmount, then change its size:
      // a live observer would report it.
      const holder = document.createElement("div");
      document.body.appendChild(holder);
      await screen.unmount();
      holder.appendChild(node);
      spy.mockClear();
      node.style.width = "100px";
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(spy).not.toHaveBeenCalled();
      holder.remove();
    });

    test("after a second surface throws, the first is still registered and measuring", async () => {
      errors.allow();
      const store = createWindowManager();
      const tree = (width: number) => (
        <WindowManager.Root manager={store}>
          <WindowManager.Boundary data-testid="first" style={{ width, height: 200 }} />
          <ErrorCatcher onError={() => undefined}>
            <WindowManager.Boundary data-testid="second" />
          </ErrorCatcher>
        </WindowManager.Root>
      );
      const screen = await renderApp(tree(300), { expectErrors: true });
      expect(document.querySelectorAll("[data-window-surface]")).toHaveLength(1);
      expect(document.querySelector("[data-testid=first]")).not.toBeNull();
      expect(document.querySelector("[data-testid=second]")).toBeNull();
      await expect.poll(() => store.getSnapshot().bounds.width).toBe(300);
      await screen.rerender(tree(450));
      await expect.poll(() => store.getSnapshot().bounds.width).toBe(450);
    });

    test("a viewport outside a root throws the same error as the other parts", async () => {
      errors.allow();
      const caught: Error[] = [];
      await renderApp(
        <ErrorCatcher onError={(error) => caught.push(error)}>
          <WindowManager.Viewport />
        </ErrorCatcher>,
        { expectErrors: true },
      );
      expect(caught.length).toBeGreaterThan(0);
      expect(caught[0]?.message).toContain("must be used inside <WindowManager.Root>");
    });

    test("hydrating server markup that holds a viewport logs nothing and the surface appears", async () => {
      // The server project asserts that the server renders exactly this markup.
      const container = document.createElement("div");
      container.innerHTML = '<div data-testid="app"></div>';
      document.body.appendChild(container);
      const recoverable = vi.fn();
      const root = hydrateRoot(
        container,
        <StrictMode>
          <WindowManager.Root>
            <div data-testid="app">
              <WindowManager.Viewport data-testid="hydrated" />
            </div>
          </WindowManager.Root>
        </StrictMode>,
        { onRecoverableError: recoverable },
      );
      await expect.poll(() => document.querySelector("[data-testid=hydrated]")).not.toBeNull();
      expect(recoverable).not.toHaveBeenCalled();
      root.unmount();
      container.remove();
    });
  });
});

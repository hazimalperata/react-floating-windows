import { Profiler, StrictMode, useLayoutEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushSync } from "react-dom";
import { render } from "vitest-browser-react";
import {
  Window,
  WindowManager,
  createWindowManager,
  useWindowManager,
  useWindows,
  type Layout,
  type Rect,
} from "../../src";
import { Win, barOf, dragBy, frameOf, rectOf, renderOwned } from "./desk";
import { failOnConsoleError, flushFrame, pointer, renderApp, renderDesktop } from "./helpers";

failOnConsoleError();

const KEY = "desk";
beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

const entry = (rect: Rect, extra: Record<string, unknown> = {}) => ({
  open: true,
  rect,
  stage: "normal",
  zone: null,
  restoreRect: null,
  prevStage: null,
  ...extra,
});
const layoutOf = (windows: Record<string, Rect>, version = 1): Layout =>
  ({
    version,
    windows: Object.fromEntries(Object.entries(windows).map(([id, rect]) => [id, entry(rect)])),
    order: Object.keys(windows),
    activeId: Object.keys(windows).at(-1) ?? null,
  }) as Layout;

const SIZE = { width: 800, height: 600 };
const FROM = { x: 150, y: 110 };
const MOVED: Rect = { x: 120, y: 130, width: 300, height: 200 };

/** A root that owns its store, with a boundary and one window `a`. */
function Owned({
  extra,
  windows = <Win id="a" />,
  ...root
}: Omit<React.ComponentProps<typeof WindowManager.Root>, "children"> & {
  extra?: ReactNode;
  windows?: ReactNode;
}) {
  return (
    <WindowManager.Root {...root}>
      <WindowManager.Boundary data-testid="boundary" style={SIZE} />
      {windows}
      {extra}
    </WindowManager.Root>
  );
}
const boundaryEl = () => document.querySelector<HTMLElement>('[data-testid="boundary"]')!;

/** Drags window `a` by (+20, +30) and releases; resolves once the drag has landed. */
async function dragA(boundary: HTMLElement, id = "a") {
  const p = await dragBy(id, boundary, FROM, { x: 170, y: 140 });
  p.up();
  await vi.waitFor(() => expect(frameOf(id).hasAttribute("data-dragging")).toBe(false));
}

const saved = (key = KEY) => JSON.parse(localStorage.getItem(key) ?? "null") as Layout | null;

describe("onLayoutChange", () => {
  test("is called once after a committed drag, never during it, and not at mount", async () => {
    const onLayoutChange = vi.fn();
    const { boundary, store } = await renderDesktop(<Win id="a" />, { root: { onLayoutChange } });
    expect(onLayoutChange).not.toHaveBeenCalled();

    const p = await dragBy("a", boundary(), FROM, { x: 170, y: 140 }, { x: 190, y: 150 });
    expect(onLayoutChange).not.toHaveBeenCalled();
    p.up();
    await vi.waitFor(() => expect(onLayoutChange).toHaveBeenCalledTimes(1));
    const layout = onLayoutChange.mock.calls[0]?.[0] as Layout;
    expect(layout.windows.a?.rect).toEqual({ x: 140, y: 140, width: 300, height: 200 });
    expect(layout).toEqual(store.getLayout());
  });

  test("a cancelled drag reports nothing", async () => {
    const onLayoutChange = vi.fn();
    const { boundary } = await renderDesktop(<Win id="a" />, { root: { onLayoutChange } });
    const p = await dragBy("a", boundary(), FROM, { x: 170, y: 140 });
    p.cancel();
    await vi.waitFor(() => expect(frameOf("a").hasAttribute("data-dragging")).toBe(false));
    expect(onLayoutChange).not.toHaveBeenCalled();
  });

  test("works with a root that owns its store", async () => {
    const onLayoutChange = vi.fn();
    await renderApp(<Owned onLayoutChange={onLayoutChange} />);
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(onLayoutChange).toHaveBeenCalledTimes(1));
    expect((onLayoutChange.mock.calls[0]?.[0] as Layout).windows.a?.rect).toEqual(MOVED);
  });
});

describe("defaultLayout", () => {
  test("places a window at the layout's rectangle instead of its defaultPosition", async () => {
    const rect = { x: 40, y: 50, width: 260, height: 180 };
    await renderApp(<Owned defaultLayout={layoutOf({ a: rect })} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("40px"));
    expect(frameOf("a").style.getPropertyValue("--window-width")).toBe("260px");
  });

  test("with a store passed through manager", async () => {
    const rect = { x: 40, y: 50, width: 260, height: 180 };
    const { store } = await renderDesktop(<Win id="a" />, {
      root: { defaultLayout: layoutOf({ a: rect }) },
    });
    await vi.waitFor(() => expect(rectOf(store, "a")).toEqual(rect));
  });

  test("a store passed through manager keeps its arrangement when the root mounts again", async () => {
    const store = createWindowManager();
    const defaultLayout = layoutOf({ a: { x: 40, y: 50, width: 260, height: 180 } });
    const tree = (shown: boolean) => (
      <>
        {shown ? (
          <WindowManager.Root manager={store} defaultLayout={defaultLayout}>
            <WindowManager.Boundary style={SIZE} />
            <Win id="a" />
          </WindowManager.Root>
        ) : null}
      </>
    );
    const view = await renderApp(tree(true));
    await vi.waitFor(() => expect(rectOf(store, "a")).toMatchObject({ x: 40, y: 50 }));
    store.moveBy("a", { x: 32, y: 0 });
    await view.rerender(tree(false));
    await view.rerender(tree(true));
    await vi.waitFor(() => expect(store.getSnapshot().windows.a?.placed).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(rectOf(store, "a")).toMatchObject({ x: 72, y: 50 });
  });

  test("a later change of the prop does nothing", async () => {
    const first = { x: 40, y: 50, width: 260, height: 180 };
    const view = await renderApp(<Owned defaultLayout={layoutOf({ a: first })} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("40px"));
    await view.rerender(
      <Owned defaultLayout={layoutOf({ a: { x: 300, y: 300, width: 200, height: 200 } })} />,
    );
    expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("40px");
  });
});

describe("controlled layout", () => {
  function Controlled({ onChange }: { onChange?: (layout: Layout) => void }) {
    const [layout, setLayout] = useState(
      layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } }),
    );
    return (
      <>
        <button
          data-testid="next"
          onClick={() => setLayout(layoutOf({ a: { x: 200, y: 220, width: 300, height: 200 } }))}
        />
        <button data-testid="same" onClick={() => setLayout((l) => structuredClone(l))} />
        <Owned
          layout={layout}
          onLayoutChange={(next) => {
            onChange?.(next);
          }}
        />
      </>
    );
  }
  const click = (id: string) =>
    document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click();

  test("a new layout object from the parent moves the windows", async () => {
    await renderApp(<Controlled />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("10px"));
    click("next");
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("200px"));
    expect(frameOf("a").style.getPropertyValue("--window-y")).toBe("220px");
  });

  test("applying the prop is not reported, a user's drag is, and is not reverted", async () => {
    const onChange = vi.fn();
    await renderApp(<Controlled onChange={onChange} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("10px"));
    click("next");
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("200px"));
    expect(onChange).not.toHaveBeenCalled();

    await dragA(boundaryEl());
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    // The parent re-renders with an equal layout: the drag stays.
    click("same");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("220px");
  });

  test("an equal layout in a new object changes nothing, a different one applies once", async () => {
    const store = createWindowManager();
    const setLayout = vi.spyOn(store, "setLayout");
    const first = layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } });
    const tree = (layout: Layout) => (
      <WindowManager.Root manager={store} layout={layout}>
        <WindowManager.Boundary style={SIZE} />
        <Win id="a" />
      </WindowManager.Root>
    );
    const view = await renderApp(tree(first));
    await vi.waitFor(() => expect(store.getLayout().windows.a?.rect).toMatchObject({ x: 10 }));
    const atMount = setLayout.mock.calls.length;
    await view.rerender(tree(structuredClone(store.getLayout())));
    await view.rerender(tree(structuredClone(first)));
    // The second one differs from what the store reports only by the stacking and focus it
    // added itself, which setLayout accepts without a change; it is what the store holds now.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(rectOf(store, "a")).toMatchObject({ x: 10, y: 20 });
    const other = layoutOf({ a: { x: 300, y: 300, width: 300, height: 200 } });
    await view.rerender(tree(other));
    await vi.waitFor(() => expect(rectOf(store, "a")).toMatchObject({ x: 300, y: 300 }));
    expect(setLayout.mock.calls.length).toBeGreaterThan(atMount);
  });
});

describe("persist", () => {
  test("after a drag the storage holds a layout with the new rectangle", async () => {
    await renderApp(<Owned persist={{ key: KEY }} />);
    expect(localStorage.getItem(KEY)).toBeNull();
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(saved()?.windows.a?.rect).toEqual(MOVED));
    expect(saved()?.version).toBe(1);
  });

  test("a new mount shows the window at the saved rectangle before the first paint", async () => {
    const first = await renderApp(<Owned persist={{ key: KEY }} />);
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(saved()?.windows.a?.rect).toEqual(MOVED));
    await first.unmount();

    // The frame is rendered by the root's own commit, after its layout effect has applied the
    // saved layout; a wrapper's layout effect runs first, so a mutation observer, which reports
    // before the next paint, is what sees the frame arrive.
    const seen: string[] = [];
    function Wrapper({ children }: { children: ReactNode }) {
      useLayoutEffect(() => {
        const observer = new MutationObserver(() => {
          const frame = document.querySelector<HTMLElement>('[data-window="a"]');
          if (frame === null || seen.length > 0) return;
          const read = (name: string) => frame.style.getPropertyValue(name);
          seen.push(
            [
              read("--window-x"),
              read("--window-y"),
              read("--window-width"),
              read("--window-height"),
            ].join(","),
          );
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
      }, []);
      return children;
    }
    await render(
      <Wrapper>
        <Owned persist={{ key: KEY }} />
      </Wrapper>,
      { wrapper: StrictMode },
    );
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toBe("120px,130px,300px,200px");
  });

  test("a saved layout wins over defaultLayout, a controlled layout over the saved one", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } })),
    );
    const view = await renderApp(
      <Owned
        persist={{ key: KEY }}
        defaultLayout={layoutOf({ a: { x: 400, y: 300, width: 300, height: 200 } })}
      />,
    );
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("60px"));
    await view.unmount();

    await renderApp(
      <Owned
        persist={{ key: KEY }}
        layout={layoutOf({ a: { x: 500, y: 100, width: 300, height: 200 } })}
      />,
    );
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("500px"));
  });

  test("with a store passed through manager the same precedence holds", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } })),
    );
    const { store } = await renderDesktop(<Win id="a" />, {
      root: {
        persist: { key: KEY },
        defaultLayout: layoutOf({ a: { x: 400, y: 300, width: 300, height: 200 } }),
      },
    });
    await vi.waitFor(() => expect(rectOf(store, "a")).toMatchObject({ x: 60, y: 70 }));
    await dragA(document.querySelector<HTMLElement>('[data-testid="boundary"]')!);
    await vi.waitFor(() => expect(saved()?.windows.a?.rect).toMatchObject({ x: 80, y: 100 }));
  });

  test("StrictMode neither writes at mount, nor loses the saved layout, nor reports it", async () => {
    const onLayoutChange = vi.fn();
    const stored = JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } }));
    localStorage.setItem(KEY, stored);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    await renderApp(<Owned persist={{ key: KEY }} onLayoutChange={onLayoutChange} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("60px"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(setItem).not.toHaveBeenCalled();
    expect(onLayoutChange).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBe(stored);
    setItem.mockRestore();
  });

  test("a version that differs from the saved one ignores it", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } }, 1)),
    );
    await renderApp(<Owned persist={{ key: KEY, version: 2 }} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("100px"));
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(saved()?.version).toBe(2));
  });

  test("a custom storage is used instead of localStorage", async () => {
    const data = new Map<string, string>([
      [KEY, JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } }))],
    ]);
    const storage = {
      getItem: vi.fn((key: string) => data.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => void data.set(key, value)),
    };
    await renderApp(<Owned persist={{ key: KEY, storage }} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("60px"));
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(storage.setItem).toHaveBeenCalled());
    expect((JSON.parse(data.get(KEY)!) as Layout).windows.a?.rect).toMatchObject({ x: 80, y: 100 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe("a changed persist key or storage", () => {
  type Persist = NonNullable<React.ComponentProps<typeof WindowManager.Root>["persist"]>;
  let switchTo: (persist: Persist | undefined) => void = () => undefined;
  /** An owned root whose `persist` the test changes, in the task it chooses (`flushSync`). */
  function Switchable({
    initial,
    ...root
  }: { initial: Persist } & Omit<React.ComponentProps<typeof Owned>, "persist">) {
    const [persist, setPersist] = useState<Persist | undefined>(initial);
    useLayoutEffect(() => {
      switchTo = setPersist;
    }, []);
    return <Owned persist={persist} {...root} />;
  }
  const x = () => frameOf("a").style.getPropertyValue("--window-x");
  /** One ArrowRight on window a's title bar: 16 px to the right, saved a microtask later. */
  const nudge = () =>
    barOf("a").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
    );
  const at400 = () => JSON.stringify(layoutOf({ a: { x: 400, y: 300, width: 300, height: 200 } }));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  test("the layout saved under the new key is applied, reported once, and survives the next change", async () => {
    localStorage.setItem("two", at400());
    const onLayoutChange = vi.fn();
    await renderApp(<Switchable initial={{ key: "one" }} onLayoutChange={onLayoutChange} />);
    await vi.waitFor(() => expect(x()).toBe("100px"));
    flushSync(() => switchTo({ key: "two" }));
    await vi.waitFor(() => expect(x()).toBe("400px"));
    await vi.waitFor(() => expect(onLayoutChange).toHaveBeenCalledTimes(1));
    expect((onLayoutChange.mock.calls[0]?.[0] as Layout).windows.a?.rect).toMatchObject({
      x: 400,
      y: 300,
    });
    expect(saved("two")?.windows.a?.rect).toMatchObject({ x: 400, y: 300 });
    nudge();
    await vi.waitFor(() => expect(saved("two")?.windows.a?.rect).toMatchObject({ x: 416, y: 300 }));
  });

  test("the old key keeps the arrangement as it was at the switch, also a change of the same task", async () => {
    localStorage.setItem("two", at400());
    await renderApp(<Switchable initial={{ key: "one" }} />);
    await vi.waitFor(() => expect(x()).toBe("100px"));
    // The move is saved a microtask later; the switch comes before that, in the same task.
    nudge();
    flushSync(() => switchTo({ key: "two" }));
    expect(saved("one")?.windows.a?.rect).toMatchObject({ x: 116, y: 100 });
    await vi.waitFor(() => expect(x()).toBe("400px"));
    await settle();
    expect(saved("two")?.windows.a?.rect).toMatchObject({ x: 400, y: 300 });
    expect(saved("one")?.windows.a?.rect).toMatchObject({ x: 116, y: 100 });
  });

  test("a new key that holds nothing gets defaultLayout", async () => {
    localStorage.setItem(
      "one",
      JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } })),
    );
    const defaultLayout = layoutOf({ a: { x: 40, y: 50, width: 260, height: 180 } });
    await renderApp(<Switchable initial={{ key: "one" }} defaultLayout={defaultLayout} />);
    await vi.waitFor(() => expect(x()).toBe("60px"));
    flushSync(() => switchTo({ key: "two" }));
    await vi.waitFor(() => expect(x()).toBe("40px"));
    expect(frameOf("a").style.getPropertyValue("--window-width")).toBe("260px");
  });

  test("a new key that holds nothing, without defaultLayout, keeps the arrangement and is written at the next change", async () => {
    await renderApp(<Switchable initial={{ key: "one" }} />);
    await vi.waitFor(() => expect(x()).toBe("100px"));
    nudge();
    await vi.waitFor(() => expect(saved("one")?.windows.a?.rect).toMatchObject({ x: 116 }));
    flushSync(() => switchTo({ key: "two" }));
    await settle();
    expect(x()).toBe("116px");
    expect(localStorage.getItem("two")).toBeNull();
    nudge();
    await vi.waitFor(() => expect(saved("two")?.windows.a?.rect).toMatchObject({ x: 132 }));
    expect(saved("one")?.windows.a?.rect).toMatchObject({ x: 116 });
  });

  const mapStorage = (entries: [string, string][]) => {
    const data = new Map(entries);
    return {
      data,
      getItem: vi.fn((key: string) => data.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => void data.set(key, value)),
    };
  };
  const rectIn = (storage: ReturnType<typeof mapStorage>) =>
    (JSON.parse(storage.data.get(KEY) ?? "null") as Layout | null)?.windows.a?.rect;

  test("a new storage object with the same key is written to from then on, and not read", async () => {
    const first = mapStorage([]);
    const second = mapStorage([[KEY, at400()]]);
    await renderApp(<Switchable initial={{ key: KEY, storage: first }} />);
    await vi.waitFor(() => expect(x()).toBe("100px"));
    nudge();
    flushSync(() => switchTo({ key: KEY, storage: second }));
    // The old storage gets the arrangement of the switch; the new one is not read.
    expect(rectIn(first)).toMatchObject({ x: 116, y: 100 });
    await settle();
    expect(x()).toBe("116px");
    expect(second.getItem).not.toHaveBeenCalled();
    nudge();
    await vi.waitFor(() => expect(rectIn(second)).toMatchObject({ x: 132, y: 100 }));
    expect(rectIn(first)).toMatchObject({ x: 116, y: 100 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  test("an inline storage object, new on every render, reads, applies, reports and writes nothing more", async () => {
    const backing = mapStorage([[KEY, at400()]]);
    const onLayoutChange = vi.fn();
    // A new object each time, over the same storage.
    const tree = () => (
      <Owned
        persist={{
          key: KEY,
          storage: { getItem: backing.getItem, setItem: backing.setItem },
        }}
        onLayoutChange={onLayoutChange}
      />
    );
    const screen = await renderApp(tree());
    await vi.waitFor(() => expect(x()).toBe("400px"));
    await settle();
    const reads = backing.getItem.mock.calls.length;
    const writes = backing.setItem.mock.calls.length;
    const reports = onLayoutChange.mock.calls.length;
    for (let render = 0; render < 5; render++) await screen.rerender(tree());
    await settle();
    expect(backing.getItem).toHaveBeenCalledTimes(reads);
    expect(backing.setItem).toHaveBeenCalledTimes(writes);
    expect(onLayoutChange).toHaveBeenCalledTimes(reports);
    expect(x()).toBe("400px");
    // And it still saves.
    nudge();
    await vi.waitFor(() => expect(rectIn(backing)).toMatchObject({ x: 416, y: 300 }));
  });

  test("turning persist off keeps the arrangement on screen, and the old key gets its last write", async () => {
    const defaultLayout = layoutOf({ a: { x: 40, y: 50, width: 260, height: 180 } });
    await renderApp(<Switchable initial={{ key: "one" }} defaultLayout={defaultLayout} />);
    await vi.waitFor(() => expect(x()).toBe("40px"));
    nudge();
    flushSync(() => switchTo(undefined));
    expect(saved("one")?.windows.a?.rect).toMatchObject({ x: 56, y: 50 });
    await settle();
    expect(x()).toBe("56px");
    nudge();
    await vi.waitFor(() => expect(x()).toBe("72px"));
    await settle();
    expect(saved("one")?.windows.a?.rect).toMatchObject({ x: 56, y: 50 });
  });

  test("with a controlled layout a key change reads nothing, and the next change is written under the new key", async () => {
    localStorage.setItem("two", at400());
    await renderApp(
      <Switchable
        initial={{ key: "one" }}
        layout={layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } })}
      />,
    );
    await vi.waitFor(() => expect(x()).toBe("10px"));
    flushSync(() => switchTo({ key: "two" }));
    await settle();
    expect(x()).toBe("10px");
    nudge();
    await vi.waitFor(() => expect(saved("two")?.windows.a?.rect).toMatchObject({ x: 26, y: 20 }));
  });
});

describe("a storage that fails never breaks the manager", () => {
  test("junk in storage: the window keeps its default place and the manager works", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const junk of ["{not json", "42", "null", "[]", '{"version":1}', ""]) {
      localStorage.setItem(KEY, junk);
      const view = await renderApp(<Owned persist={{ key: KEY }} />);
      await vi.waitFor(() =>
        expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("100px"),
      );
      await dragA(boundaryEl());
      await vi.waitFor(() => expect(saved()?.windows.a?.rect).toEqual(MOVED));
      await view.unmount();
    }
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  test("getItem and setItem that throw: nothing thrown, one warning, the window still drags", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const storage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    await renderApp(<Owned persist={{ key: KEY, storage }} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("100px"));
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("120px"));
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("140px"));
    // One warning per manager, however many reads and writes failed.
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  test("a setItem that throws leaves the layout callback and the window alone", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const onLayoutChange = vi.fn();
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    await renderApp(<Owned persist={{ key: KEY, storage }} onLayoutChange={onLayoutChange} />);
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(onLayoutChange).toHaveBeenCalledTimes(1));
    warn.mockRestore();
  });

  test("a localStorage that cannot even be reached: nothing thrown, the manager works", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    // An own accessor in some engines, inherited in others: put back whichever it was.
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError: access denied");
      },
    });
    try {
      await renderApp(<Owned persist={{ key: KEY }} />);
      await vi.waitFor(() =>
        expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("100px"),
      );
      await dragA(boundaryEl());
      await vi.waitFor(() =>
        expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("120px"),
      );
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      if (original === undefined) Reflect.deleteProperty(window, "localStorage");
      else Object.defineProperty(window, "localStorage", original);
      warn.mockRestore();
    }
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe("window callbacks while dragging", () => {
  test("onRectChange is called on each frame of a drag, onRectChangeEnd once at the end", async () => {
    const onRectChange = vi.fn();
    const onRectChangeEnd = vi.fn();
    const { boundary } = await renderDesktop(
      <Win id="a" onRectChange={onRectChange} onRectChangeEnd={onRectChangeEnd} />,
    );
    const p = await dragBy(
      "a",
      boundary(),
      FROM,
      { x: 170, y: 140 },
      { x: 190, y: 150 },
      { x: 210, y: 160 },
    );
    expect(onRectChange.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(onRectChange.mock.calls.at(-1)?.[0]).toEqual({
      x: 160,
      y: 150,
      width: 300,
      height: 200,
    });
    expect(onRectChangeEnd).not.toHaveBeenCalled();
    p.up();
    await vi.waitFor(() => expect(onRectChangeEnd).toHaveBeenCalledTimes(1));
    expect(onRectChangeEnd).toHaveBeenCalledWith({ x: 160, y: 150, width: 300, height: 200 });
  });
});

describe("forgetOnUnmount", () => {
  function Toggle({ forget, children }: { forget: boolean; children?: ReactNode }) {
    const [shown, setShown] = useState(true);
    return (
      <>
        <button data-testid="toggle" onClick={() => setShown((value) => !value)} />
        {shown ? <Win id="a" forgetOnUnmount={forget} /> : null}
        {children}
      </>
    );
  }
  const toggle = () => document.querySelector<HTMLElement>('[data-testid="toggle"]')!.click();

  test("with the prop, an unmounted window leaves no entry, also not in the storage", async () => {
    const { store } = await renderDesktop(<Toggle forget />, { root: { persist: { key: KEY } } });
    await dragA(document.querySelector<HTMLElement>('[data-testid="boundary"]')!);
    await vi.waitFor(() => expect(saved()?.windows.a).toBeDefined());
    toggle();
    await vi.waitFor(() => expect(store.getLayout().windows.a).toBeUndefined());
    await vi.waitFor(() => expect(saved()?.windows.a).toBeUndefined());
  });

  test("without the prop, the entry stays", async () => {
    const { store } = await renderDesktop(<Toggle forget={false} />, {
      root: { persist: { key: KEY } },
    });
    await dragA(document.querySelector<HTMLElement>('[data-testid="boundary"]')!);
    toggle();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(store.getLayout().windows.a?.rect).toEqual(MOVED);
    expect(saved()?.windows.a?.rect).toEqual(MOVED);
  });

  test("under StrictMode a mounted window keeps the entry of a saved layout", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } })),
    );
    const { store } = await renderDesktop(<Win id="a" forgetOnUnmount />, {
      root: { persist: { key: KEY } },
    });
    await vi.waitFor(() => expect(rectOf(store, "a")).toMatchObject({ x: 60, y: 70 }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(store.getLayout().windows.a?.rect).toMatchObject({ x: 60, y: 70 });
    expect(barOf("a")).toBeTruthy();
  });
});

describe("what the manager makes of a controlled layout", () => {
  const outside = layoutOf({ a: { x: 2000, y: 20, width: 300, height: 200 } });

  test("a rectangle outside the surface is reported back once, clamped, and feeding it back settles", async () => {
    const calls: Layout[] = [];
    function Parent() {
      const [layout, setLayout] = useState(outside);
      return (
        <Owned
          keepInBounds="full"
          layout={layout}
          onLayoutChange={(next) => {
            calls.push(next);
            setLayout(next);
          }}
        />
      );
    }
    await renderApp(<Parent />);
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(calls).toHaveLength(1);
    const rect = calls[0]?.windows.a?.rect;
    expect(rect?.x).toBeLessThanOrEqual(500);
    expect(rect?.x).toBeGreaterThan(0);
  });

  test("a prop applied later that the store has to adjust is reported with the adjustment", async () => {
    const onChange = vi.fn();
    function Parent() {
      const [layout, setLayout] = useState(
        layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } }),
      );
      return (
        <>
          <button data-testid="far" onClick={() => setLayout(outside)} />
          <Owned keepInBounds="full" layout={layout} onLayoutChange={onChange} />
        </>
      );
    }
    await renderApp(<Parent />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("10px"));
    expect(onChange).not.toHaveBeenCalled();
    document.querySelector<HTMLElement>('[data-testid="far"]')!.click();
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect((onChange.mock.calls[0]?.[0] as Layout).windows.a?.rect.x).toBeLessThanOrEqual(500);
  });

  test("a prop that only adds an entry for a window not mounted yet is saved", async () => {
    let setParent: (layout: Layout) => void = () => undefined;
    function Parent() {
      const [layout, setLayout] = useState(
        layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } }),
      );
      useLayoutEffect(() => {
        setParent = setLayout;
      }, []);
      return <Owned layout={layout} persist={{ key: KEY }} />;
    }
    await renderApp(<Parent />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("10px"));
    flushSync(() =>
      setParent(
        layoutOf({
          a: { x: 10, y: 20, width: 300, height: 200 },
          ghost: { x: 50, y: 60, width: 200, height: 100 },
        }),
      ),
    );
    // No window with that id exists: the store only remembers it, and tells nobody.
    await vi.waitFor(() =>
      expect(Object.keys(saved()?.windows ?? {}).sort()).toEqual(["a", "ghost"]),
    );
  });

  test("a prop whose adjusted form is what the store already holds is still reported adjusted", async () => {
    const onChange = vi.fn();
    let setParent: (layout: Layout) => void = () => undefined;
    function Parent() {
      // 500 is the furthest right a 300 wide window goes on an 800 wide surface.
      const [layout, setLayout] = useState(
        layoutOf({ a: { x: 500, y: 20, width: 300, height: 200 } }),
      );
      useLayoutEffect(() => {
        setParent = setLayout;
      }, []);
      return <Owned keepInBounds="full" layout={layout} onLayoutChange={onChange} />;
    }
    await renderApp(<Parent />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("500px"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onChange).not.toHaveBeenCalled();
    flushSync(() => setParent(layoutOf({ a: { x: 2000, y: 20, width: 300, height: 200 } })));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect((onChange.mock.calls[0]?.[0] as Layout).windows.a?.rect.x).toBe(500);
  });

  test("a user change in the same task as a prop application is reported", async () => {
    const store = createWindowManager();
    const onChange = vi.fn();
    let setParent: (layout: Layout) => void = () => undefined;
    function Parent() {
      const [layout, setLayout] = useState(
        layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } }),
      );
      useLayoutEffect(() => {
        setParent = setLayout;
      }, []);
      return (
        <WindowManager.Root manager={store} layout={layout} onLayoutChange={onChange}>
          <WindowManager.Boundary style={SIZE} />
          <Win id="a" />
        </WindowManager.Root>
      );
    }
    await renderApp(<Parent />);
    await vi.waitFor(() => expect(rectOf(store, "a")).toMatchObject({ x: 10 }));
    // The prop is applied when flushSync returns; the move comes right after, in the same task.
    flushSync(() => setParent(layoutOf({ a: { x: 200, y: 220, width: 300, height: 200 } })));
    expect(rectOf(store, "a")).toMatchObject({ x: 200 });
    store.moveBy("a", { x: 5, y: 0 });
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect((onChange.mock.calls[0]?.[0] as Layout).windows.a?.rect.x).toBe(205);
  });
});

describe("persistence around unmount", () => {
  const entries = () =>
    JSON.stringify(
      layoutOf({
        a: { x: 60, y: 70, width: 300, height: 200 },
        b: { x: 160, y: 170, width: 300, height: 200 },
      }),
    );

  test("a keyboard move in the task the root unmounts in is saved", async () => {
    const { screen } = await renderOwned(<Win id="a" />, { persist: { key: KEY } });
    barOf("a").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
    );
    await screen.unmount();
    await vi.waitFor(() => expect(saved()?.windows.a?.rect).toMatchObject({ x: 116, y: 100 }));
    expect(saved()?.activeId).toBe("a");
  });

  test("two forgetOnUnmount windows that really unmount leave neither entry behind", async () => {
    localStorage.setItem(KEY, entries());
    const { screen } = await renderOwned(
      <>
        <Win id="a" forgetOnUnmount />
        <Win id="b" forgetOnUnmount />
      </>,
      { persist: { key: KEY } },
    );
    await vi.waitFor(() => expect(frameOf("b").style.getPropertyValue("--window-x")).toBe("160px"));
    await screen.unmount();
    await vi.waitFor(() => expect(Object.keys(saved()?.windows ?? { x: 1 })).toEqual([]));
  });

  test("the same tree under StrictMode, left mounted, keeps both entries and writes nothing", async () => {
    const stored = entries();
    localStorage.setItem(KEY, stored);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { store } = await renderOwned(
      <>
        <Win id="a" forgetOnUnmount />
        <Win id="b" forgetOnUnmount />
      </>,
      { persist: { key: KEY } },
    );
    await vi.waitFor(() => expect(frameOf("b").style.getPropertyValue("--window-x")).toBe("160px"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(Object.keys(store.getLayout().windows).sort()).toEqual(["a", "b"]);
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBe(stored);
    setItem.mockRestore();
  });

  test("forget(id) on the store prunes an entry that never comes back", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(
        layoutOf({
          a: { x: 60, y: 70, width: 300, height: 200 },
          gone: { x: 160, y: 170, width: 300, height: 200 },
        }),
      ),
    );
    function Forget() {
      const store = useWindowManager();
      return <button data-testid="forget" onClick={() => store.forget("gone")} />;
    }
    await renderOwned(
      <>
        <Win id="a" />
        <Forget />
      </>,
      { persist: { key: KEY } },
    );
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("60px"));
    expect(Object.keys(saved()?.windows ?? {}).sort()).toEqual(["a", "gone"]);
    document.querySelector<HTMLElement>('[data-testid="forget"]')!.click();
    await vi.waitFor(() => expect(Object.keys(saved()?.windows ?? {})).toEqual(["a"]));
  });

  test("forget(id) of a window that is not mounted re-renders no reader of the windows, and the saved layout drops it", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(
        layoutOf({
          a: { x: 60, y: 70, width: 300, height: 200 },
          gone: { x: 160, y: 170, width: 300, height: 200 },
        }),
      ),
    );
    const renders = vi.fn();
    function Reader() {
      return <output>{useWindows().length}</output>;
    }
    function Forget() {
      const store = useWindowManager();
      return <button data-testid="forget" onClick={() => store.forget("gone")} />;
    }
    await renderOwned(
      <>
        <Win id="a" />
        <Profiler id="reader" onRender={renders}>
          <Reader />
        </Profiler>
        <Forget />
      </>,
      { persist: { key: KEY } },
    );
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("60px"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    renders.mockClear();
    document.querySelector<HTMLElement>('[data-testid="forget"]')!.click();
    await vi.waitFor(() => expect(Object.keys(saved()?.windows ?? {})).toEqual(["a"]));
    expect(renders).not.toHaveBeenCalled();
  });

  test("a window that mounts later lands on the rectangle saved for its id", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify(
        layoutOf({
          a: { x: 60, y: 70, width: 300, height: 200 },
          late: { x: 400, y: 300, width: 260, height: 180 },
        }),
      ),
    );
    function Later() {
      const [shown, setShown] = useState(false);
      useLayoutEffect(() => {
        const timer = setTimeout(() => setShown(true), 80);
        return () => clearTimeout(timer);
      }, []);
      return shown ? <Win id="late" /> : null;
    }
    await renderOwned(
      <>
        <Win id="a" />
        <Later />
      </>,
      { persist: { key: KEY } },
    );
    await vi.waitFor(() =>
      expect(frameOf("late").style.getPropertyValue("--window-x")).toBe("400px"),
    );
    expect(frameOf("late").style.getPropertyValue("--window-width")).toBe("260px");
  });

  test("a persist.version that differs from an external manager's warns once and the manager's wins", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    localStorage.setItem(
      KEY,
      JSON.stringify(layoutOf({ a: { x: 60, y: 70, width: 300, height: 200 } }, 3)),
    );
    const store = createWindowManager({ layoutVersion: 3 });
    await renderApp(
      <WindowManager.Root manager={store} persist={{ key: KEY, version: 2 }}>
        <WindowManager.Boundary data-testid="boundary" style={SIZE} />
        <Win id="a" />
      </WindowManager.Root>,
    );
    await vi.waitFor(() => expect(rectOf(store, "a")).toMatchObject({ x: 60, y: 70 }));
    await dragA(boundaryEl());
    await vi.waitFor(() => expect(saved()?.version).toBe(3));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("persist.version");
    warn.mockRestore();
  });
});

describe("the zone split in the layout", () => {
  const withSplit = (layout: Layout): Layout => ({
    ...layout,
    zoneSplit: { x: 0.6, yLeft: 0.5, yRight: 0.5 },
  });
  const plain = layoutOf({ a: { x: 10, y: 20, width: 300, height: 200 } });

  test.each([
    ["without a zoneSplit", plain],
    ["with a zoneSplit", withSplit(plain)],
  ])("a controlled layout %s mounts without reporting a change", async (_name, layout) => {
    const onLayoutChange = vi.fn();
    await renderApp(<Owned layout={layout} onLayoutChange={onLayoutChange} />);
    await vi.waitFor(() => expect(frameOf("a").style.getPropertyValue("--window-x")).toBe("10px"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onLayoutChange).not.toHaveBeenCalled();
  });

  test("a linked resize reports once, after the release, with the new split", async () => {
    const onLayoutChange = vi.fn();
    const { store } = await renderOwned(
      <>
        <Win id="a">
          <Window.ResizeHandle direction="right" />
        </Win>
        <Win id="b" defaultPosition={{ x: 450, y: 50 }} />
      </>,
      { onLayoutChange },
    );
    store.snap("a", "left");
    store.snap("b", "right");
    await vi.waitFor(() => {
      expect(frameOf("a").style.getPropertyValue("--window-width")).toBe("400px");
      expect(frameOf("b").style.getPropertyValue("--window-x")).toBe("400px");
      expect((onLayoutChange.mock.lastCall?.[0] as Layout | undefined)?.windows.b?.zone).toBe(
        "right",
      );
    });
    onLayoutChange.mockClear();

    const handle = document.querySelector<HTMLElement>('[data-direction="right"]');
    if (handle === null) throw new Error("no right handle");
    const box = handle.getBoundingClientRect();
    const start = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const p = pointer(handle);
    p.down(start);
    p.move({ x: start.x + 40, y: start.y });
    await flushFrame();
    p.move({ x: start.x + 80, y: start.y });
    await flushFrame();
    expect(frameOf("b").style.getPropertyValue("--window-x")).toBe("480px");
    expect(onLayoutChange).not.toHaveBeenCalled();
    p.up();
    await vi.waitFor(() => expect(onLayoutChange).toHaveBeenCalledTimes(1));
    const reported = onLayoutChange.mock.calls[0]?.[0] as Layout;
    expect(reported.zoneSplit?.x).toBeCloseTo(0.6, 10);
    expect(reported.windows.a?.rect).toEqual({ x: 0, y: 0, width: 480, height: 600 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
  });
});

import { useState, type ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { describe, expect, test, vi } from "vitest";
import { Window, createWindowManager, useWindows } from "../../src";
import { failOnConsoleError, renderDesktop } from "./helpers";

failOnConsoleError();

type RootProps = React.ComponentProps<typeof Window.Root>;

/** An open window with a frame and a title bar. */
function Notes({ id = "a", children, ...props }: Partial<RootProps> & { children?: ReactNode }) {
  return (
    <Window.Root id={id} defaultOpen {...props}>
      <Window.Frame>
        <Window.TitleBar data-testid={`bar-${id}`}>{children}</Window.TitleBar>
      </Window.Frame>
    </Window.Root>
  );
}

const rectOf = (store: ReturnType<typeof createWindowManager>, id = "a") => {
  const rect = store.getSnapshot().windows[id]?.rect;
  if (rect === undefined) throw new Error(`no window ${id}`);
  return rect;
};

describe("removing a prop removes the setting", () => {
  test("minSize: a window can be resized below it once the prop is gone", async () => {
    const { store, rerender } = await renderDesktop(
      <Notes defaultSize={{ width: 400, height: 400 }} minSize={{ width: 300, height: 300 }} />,
    );
    store.resizeTo("a", { width: 200, height: 200 });
    expect(rectOf(store)).toMatchObject({ width: 300, height: 300 });

    await rerender(<Notes defaultSize={{ width: 400, height: 400 }} />);
    await vi.waitFor(() => {
      store.resizeTo("a", { width: 200, height: 200 });
      expect(rectOf(store)).toMatchObject({ width: 200, height: 200 });
    });
  });

  test("minSize: undefined has the same effect as leaving the prop out", async () => {
    const { store, rerender } = await renderDesktop(
      <Notes defaultSize={{ width: 400, height: 400 }} minSize={{ width: 300, height: 300 }} />,
    );
    await rerender(<Notes defaultSize={{ width: 400, height: 400 }} minSize={undefined} />);
    await vi.waitFor(() => {
      store.resizeTo("a", { width: 200, height: 200 });
      expect(rectOf(store)).toMatchObject({ width: 200, height: 200 });
    });
  });

  test("maxSize: a window can be resized above it once the prop is gone", async () => {
    const { store, rerender } = await renderDesktop(
      <Notes defaultSize={{ width: 300, height: 200 }} maxSize={{ width: 400, height: 300 }} />,
    );
    store.resizeTo("a", { width: 600, height: 500 });
    expect(rectOf(store)).toMatchObject({ width: 400, height: 300 });

    await rerender(<Notes defaultSize={{ width: 300, height: 200 }} />);
    await vi.waitFor(() => {
      store.resizeTo("a", { width: 600, height: 500 });
      expect(rectOf(store)).toMatchObject({ width: 600, height: 500 });
    });
  });

  test("aspectRatio: a window is resized freely once the prop is gone", async () => {
    const { store, rerender } = await renderDesktop(
      <Notes defaultSize={{ width: 400, height: 200 }} aspectRatio={2} />,
    );
    store.resizeTo("a", { width: 400, height: 400 });
    const { width, height } = rectOf(store);
    expect(width / height).toBeCloseTo(2, 5);

    await rerender(<Notes defaultSize={{ width: 400, height: 200 }} />);
    await vi.waitFor(() => {
      store.resizeTo("a", { width: 400, height: 400 });
      expect(rectOf(store)).toMatchObject({ width: 400, height: 400 });
    });
  });

  test("title: it disappears from useWindows", async () => {
    function Titles() {
      return (
        <output data-testid="titles">
          {useWindows()
            .map((info) => `${info.id}:${info.title ?? "-"}`)
            .join(",")}
        </output>
      );
    }
    const { rerender, screen } = await renderDesktop(
      <>
        <Titles />
        <Notes title="Notes" />
      </>,
    );
    await expect.element(screen.getByTestId("titles")).toHaveTextContent("a:Notes");
    await rerender(
      <>
        <Titles />
        <Notes />
      </>,
    );
    await expect.element(screen.getByTestId("titles")).toHaveTextContent("a:-");
  });

  test("alwaysOnTop: the window is back in the normal band", async () => {
    const { store, rerender } = await renderDesktop(
      <>
        <Notes id="a" alwaysOnTop />
        <Notes id="b" />
      </>,
    );
    expect(store.getSnapshot().order).toEqual(["b", "a"]);
    store.activate("b");
    expect(store.getSnapshot().order).toEqual(["b", "a"]);

    await rerender(
      <>
        <Notes id="a" />
        <Notes id="b" />
      </>,
    );
    await vi.waitFor(() => {
      store.activate("b");
      expect(store.getSnapshot().order).toEqual(["a", "b"]);
    });
  });

  test("snap: the window's own snapping goes and the manager's comes back", async () => {
    const store = createWindowManager({ snap: { grid: null } });
    const { rerender } = await renderDesktop(<Notes snap={{ grid: 50 }} />, {
      root: { manager: store },
    });
    expect(store.getSnap("a").grid).toBe(50);
    await rerender(<Notes />);
    await vi.waitFor(() => expect(store.getSnap("a").grid).toBeNull());
  });

  test("snap: false is cleared the same way", async () => {
    const store = createWindowManager({ snap: { grid: 20 } });
    const { rerender } = await renderDesktop(<Notes snap={false} />, { root: { manager: store } });
    expect(store.getSnap("a").grid).toBeNull();
    await rerender(<Notes />);
    await vi.waitFor(() => expect(store.getSnap("a").grid).toBe(20));
  });

  test("a prop that never had a value changes nothing and notifies nobody", async () => {
    const { store, rerender } = await renderDesktop(<Notes />);
    const before = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);
    await rerender(<Notes title={undefined} minSize={undefined} />);
    await rerender(<Notes />);
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the default size comes from the core", () => {
  test("a window with no defaultSize is 480 by 320", async () => {
    const { store } = await renderDesktop(<Notes />);
    expect(rectOf(store)).toMatchObject({ width: 480, height: 320 });
  });

  test("a percentage defaultSize reaches the core as it is", async () => {
    const { store } = await renderDesktop(<Notes defaultSize={{ width: "50%", height: 200 }} />);
    expect(rectOf(store)).toMatchObject({ width: 400, height: 200 });
  });
});

describe.each([
  { strict: true, name: "StrictMode" },
  { strict: false, name: "no StrictMode" },
])("focus at mount, $name", ({ strict }) => {
  test("two windows mounted open: the later one is active and on top", async () => {
    const { store } = await renderDesktop(
      <>
        <Notes id="a" />
        <Notes id="b" />
      </>,
      { strict },
    );
    const state = store.getSnapshot();
    expect(state.activeId).toBe("b");
    expect(state.order).toEqual(["a", "b"]);
  });

  test("a window that mounts open while another is open takes focus", async () => {
    // The same tree shape on both sides, so that window a is not remounted by the change.
    const tree = (withB: boolean) => (
      <>
        <Notes id="a" />
        {withB ? <Notes id="b" /> : null}
      </>
    );
    const { store, rerender } = await renderDesktop(tree(false), { strict });
    expect(store.getSnapshot().activeId).toBe("a");
    await rerender(tree(true));
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("b"));
    expect(store.getSnapshot().order).toEqual(["a", "b"]);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('[data-window="b"]')),
    );
  });

  test("a window rendered open by a button takes focus, and gives it back to the button on close", async () => {
    function Documents() {
      const [doc, setDoc] = useState<string | null>(null);
      return (
        <>
          <button data-testid="open-doc" onClick={() => setDoc("doc-1")}>
            Open document
          </button>
          {doc === null ? null : (
            <Window.Root id={doc} defaultOpen forgetOnUnmount>
              <Window.Frame>
                <Window.TitleBar>
                  <Window.Title>{doc}</Window.Title>
                  <Window.Close data-testid="close-doc" />
                </Window.TitleBar>
              </Window.Frame>
            </Window.Root>
          )}
        </>
      );
    }
    const { store } = await renderDesktop(<Documents />, { strict });
    const button = () => document.querySelector<HTMLElement>('[data-testid="open-doc"]')!;
    button().focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("doc-1"));
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('[data-window="doc-1"]')),
    );
    document.querySelector<HTMLElement>('[data-testid="close-doc"]')!.focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(document.activeElement).toBe(button()));
  });

  test("a window mounted closed stays closed and inactive", async () => {
    const { store } = await renderDesktop(
      <>
        <Notes id="a" />
        <Notes id="b" defaultOpen={false} />
      </>,
      { strict },
    );
    const state = store.getSnapshot();
    expect(state.windows.b?.open).toBe(false);
    expect(state.activeId).toBe("a");
  });

  test("a lone window mounted closed leaves nothing active", async () => {
    const { store } = await renderDesktop(<Notes id="a" defaultOpen={false} />, { strict });
    expect(store.getSnapshot().activeId).toBeNull();
    expect(store.getSnapshot().windows.a?.open).toBe(false);
  });

  test("mounting calls no callback", async () => {
    const onOpenChange = vi.fn();
    const onStageChange = vi.fn();
    const onRectChangeEnd = vi.fn();
    const props = { onOpenChange, onStageChange, onRectChangeEnd };
    const { store } = await renderDesktop(
      <>
        <Notes id="a" {...props} />
        <Notes id="b" {...props} />
      </>,
      { strict },
    );
    expect(store.getSnapshot().activeId).toBe("b");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onStageChange).not.toHaveBeenCalled();
    expect(onRectChangeEnd).not.toHaveBeenCalled();
  });

  test("a real remount from the remembered state does not take focus", async () => {
    const tree = (withB: boolean) => (
      <>
        <Notes id="a" />
        {withB ? <Notes id="b" /> : null}
      </>
    );
    const { store, rerender } = await renderDesktop(tree(true), { strict });
    await rerender(tree(false));
    await vi.waitFor(() => expect(store.getSnapshot().activeId).toBe("a"));
    await rerender(tree(true));
    await vi.waitFor(() => expect(store.getSnapshot().windows.b).toBeDefined());
    expect(store.getSnapshot().activeId).toBe("a");
  });
});

describe("the keyboard step of a store created outside", () => {
  test("it is the store's grid", async () => {
    const store = createWindowManager({ snap: { grid: 20 } });
    await renderDesktop(<Notes defaultPosition={{ x: 100, y: 100 }} />, {
      root: { manager: store },
    });
    document.querySelector<HTMLElement>('[data-testid="bar-a"]')?.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 120, y: 100 });
  });

  test("a window's own grid wins over the store's", async () => {
    const store = createWindowManager({ snap: { grid: 20 } });
    await renderDesktop(<Notes defaultPosition={{ x: 100, y: 100 }} snap={{ grid: 25 }} />, {
      root: { manager: store },
    });
    document.querySelector<HTMLElement>('[data-testid="bar-a"]')?.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 125 });
  });

  test("without a grid it is 16", async () => {
    const store = createWindowManager();
    await renderDesktop(<Notes defaultPosition={{ x: 100, y: 100 }} />, {
      root: { manager: store },
    });
    document.querySelector<HTMLElement>('[data-testid="bar-a"]')?.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(rectOf(store)).toMatchObject({ x: 116 });
  });
});

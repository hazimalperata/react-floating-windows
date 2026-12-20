import { useEffect, type ReactNode } from "react";
import { expect, vi } from "vitest";
import {
  Window,
  WindowManager,
  getWindow,
  useWindowManager,
  type Rect,
  type WindowManagerStore,
} from "../../src";
import { flushFrame, pointer, renderApp } from "./helpers";

type WinProps = Partial<React.ComponentProps<typeof Window.Root>> & {
  id: string;
  children?: ReactNode;
};

/** A window with a 30 px title bar (`data-testid="bar-<id>"`), default 300 x 200 at 100, 100. */
export function Win({ id, children, ...props }: WinProps) {
  return (
    <Window.Root
      defaultOpen
      defaultPosition={{ x: 100, y: 100 }}
      defaultSize={{ width: 300, height: 200 }}
      {...props}
      id={id}
    >
      <Window.Frame data-testid={`frame-${id}`}>
        <Window.TitleBar data-testid={`bar-${id}`} style={{ height: 30 }}>
          <Window.Title>{id}</Window.Title>
        </Window.TitleBar>
        {children}
      </Window.Frame>
    </Window.Root>
  );
}

export function barOf(id: string): HTMLElement {
  const node = document.querySelector<HTMLElement>(`[data-testid="bar-${id}"]`);
  if (node === null) throw new Error(`no title bar for ${id}`);
  return node;
}

export function frameOf(id: string): HTMLElement {
  const node = document.querySelector<HTMLElement>(`[data-window="${id}"]`);
  if (node === null) throw new Error(`no frame for ${id}`);
  return node;
}

/** The committed rectangle of a window. */
export function rectOf(store: WindowManagerStore, id: string): Rect {
  const win = getWindow(store.getSnapshot(), id);
  if (win === undefined) throw new Error(`no window ${id}`);
  return win.rect;
}

/** An element's box in the boundary's own coordinates. */
export function boxIn(boundary: HTMLElement, element: Element) {
  const at = boundary.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return {
    x: Math.round(box.left - at.left),
    y: Math.round(box.top - at.top),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
}

/**
 * Presses window `id`'s title bar at `from` and moves to each of `to` (boundary coordinates),
 * one frame apart. The pointer stays down: the caller releases it with `up()`.
 */
export async function dragBy(
  id: string,
  boundary: HTMLElement,
  from: { x: number; y: number },
  ...to: { x: number; y: number }[]
) {
  const p = pointer(barOf(id), boundary);
  p.down(from);
  for (const point of to) {
    p.move(point);
    await flushFrame();
  }
  return p;
}

function Capture({ onStore }: { onStore: (store: WindowManagerStore) => void }) {
  const store = useWindowManager();
  useEffect(() => {
    onStore(store);
  }, [onStore, store]);
  return null;
}

/**
 * Like `renderDesktop`, but the root creates its own store from its props (`snap`, `layout`, ...),
 * which a store passed through `manager` would make the root ignore. The store is read back
 * through the context, once the first effects have run.
 */
export async function renderOwned(
  children: ReactNode,
  root: Omit<React.ComponentProps<typeof WindowManager.Root>, "children"> = {},
) {
  let captured: WindowManagerStore | null = null;
  const screen = await renderApp(
    <WindowManager.Root {...root}>
      <WindowManager.Boundary data-testid="boundary" style={{ width: 800, height: 600 }} />
      <Capture
        onStore={(store) => {
          captured = store;
        }}
      />
      {children}
    </WindowManager.Root>,
  );
  await vi.waitFor(() => expect(captured).not.toBeNull());
  return {
    screen,
    store: captured as unknown as WindowManagerStore,
    boundary: () => screen.getByTestId("boundary").element() as HTMLElement,
  };
}

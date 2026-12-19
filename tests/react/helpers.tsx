import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, expect, vi, type MockInstance } from "vitest";
import { render } from "vitest-browser-react";
import { createWindowManager, WindowManager } from "../../src";
import type { WindowManagerRootProps } from "../../src/react/manager/WindowManagerRoot";

// Typed loosely: the callbacks exist in React 19 only, and React 18 ignores unknown options.
const silentRootErrors: Record<string, () => undefined> = {
  onCaughtError: () => undefined,
  onUncaughtError: () => undefined,
};

type RenderOptions = {
  /** Default true. Render-count tests turn it off: StrictMode renders twice on purpose. */
  strict?: boolean;
  /** Errors an error boundary catches are logged by React; tests that expect one silence that. */
  expectErrors?: boolean;
};

export function renderApp(
  ui: ReactNode,
  { strict = true, expectErrors = false }: RenderOptions = {},
) {
  return render(ui, {
    wrapper: strict ? StrictMode : undefined,
    createRootOptions: expectErrors ? silentRootErrors : undefined,
  });
}

/**
 * Call once at the top of a test file: every test then fails if `console.error` was called,
 * except when the test calls `allow()` first.
 */
export function failOnConsoleError() {
  let spy: MockInstance<typeof console.error> | undefined;
  let allowed = false;
  beforeEach(() => {
    allowed = false;
    spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    const calls = spy?.mock.calls ?? [];
    spy?.mockRestore();
    if (!allowed) expect(calls, "console.error was called").toEqual([]);
  });
  return {
    allow() {
      allowed = true;
    },
  };
}

type DesktopOptions = RenderOptions & {
  /** Props of the `WindowManager.Root`. Default: a store created here. */
  root?: Omit<WindowManagerRootProps, "children">;
  /** Size of the boundary. Default 800 x 600. */
  size?: { width: number; height: number };
};

/**
 * A manager root with an `800 x 600` boundary, and `children` beside it (a window root may
 * be declared outside the boundary). Returns the store, the boundary element and a
 * `rerender` that keeps the same root and boundary.
 */
export async function renderDesktop(
  children: ReactNode,
  { root, size = { width: 800, height: 600 }, ...options }: DesktopOptions = {},
) {
  const store = root?.manager ?? createWindowManager();
  const tree = (content: ReactNode) => (
    <WindowManager.Root {...root} manager={store}>
      <WindowManager.Boundary data-testid="boundary" style={{ ...size }} />
      {content}
    </WindowManager.Root>
  );
  const screen = await renderApp(tree(children), options);
  return {
    screen,
    store,
    /** The boundary element. */
    boundary: () => screen.getByTestId("boundary").element() as HTMLElement,
    rerender: (next: ReactNode) => screen.rerender(tree(next)),
  };
}

/** Catches what a subtree throws while rendering or in its effects. */
export { ErrorCatcher } from "./ErrorCatcher";
export type { ReactNode };

import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, expect, vi, type MockInstance } from "vitest";
import { render } from "vitest-browser-react";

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
    createRootOptions: expectErrors
      ? { onCaughtError: () => undefined, onUncaughtError: () => undefined }
      : undefined,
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

/** Catches what a subtree throws while rendering or in its effects. */
export { ErrorCatcher } from "./ErrorCatcher";
export type { ReactNode };

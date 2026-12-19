import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from "vitest";
import { useWindows, WindowManager } from "../../src";

let spy: MockInstance<typeof console.error>;
beforeEach(() => {
  spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  const calls = spy.mock.calls;
  spy.mockRestore();
  expect(calls).toEqual([]);
});

function Count() {
  return <span>{`${useWindows().length} windows`}</span>;
}

test("a root with a boundary and a store hook renders on the server", () => {
  const html = renderToString(
    <WindowManager.Root>
      <WindowManager.Boundary data-testid="boundary" />
      <Count />
    </WindowManager.Root>,
  );
  expect(html).toContain("data-window-surface");
  expect(html).toContain('data-testid="boundary"');
  expect(html).toContain("0 windows");
});

test("a viewport renders nothing on the server", () => {
  const html = renderToString(
    <WindowManager.Root>
      <WindowManager.Viewport data-testid="viewport" />
    </WindowManager.Root>,
  );
  expect(html).not.toContain("viewport");
});

test("a viewport outside a root throws the same error as the other parts", () => {
  expect(() => renderToString(<WindowManager.Viewport />)).toThrow(
    "must be used inside <WindowManager.Root>",
  );
});

test("the markup the browser hydration test starts from is what the server renders", () => {
  const html = renderToString(
    <WindowManager.Root>
      <div data-testid="app">
        <WindowManager.Viewport data-testid="hydrated" />
      </div>
    </WindowManager.Root>,
  );
  expect(html).toBe('<div data-testid="app"></div>');
});

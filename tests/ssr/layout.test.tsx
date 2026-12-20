import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from "vitest";
import { Window, WindowManager, type Layout } from "../../src";

let spy: MockInstance<typeof console.error>;
beforeEach(() => {
  spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  const calls = spy.mock.calls;
  spy.mockRestore();
  expect(calls).toEqual([]);
});

const layout: Layout = {
  version: 1,
  windows: {
    a: {
      open: true,
      rect: { x: 10, y: 20, width: 300, height: 200 },
      stage: "normal",
      zone: null,
      restoreRect: null,
      prevStage: null,
    },
  },
  order: ["a"],
  activeId: "a",
};

test("layout props render on the server without touching storage", () => {
  // There is no `window` here: reading `localStorage` during render would throw.
  const getItem = vi.fn(() => null);
  const html = renderToString(
    <WindowManager.Root
      defaultLayout={layout}
      layout={layout}
      onLayoutChange={() => undefined}
      persist={{ key: "desk", storage: { getItem, setItem: vi.fn() } }}
    >
      <WindowManager.Boundary data-testid="boundary" />
      <WindowManager.SnapPreview />
      <Window.Root id="a" defaultOpen forgetOnUnmount>
        <Window.Frame />
      </Window.Root>
    </WindowManager.Root>,
  );
  expect(html).toContain('data-testid="boundary"');
  expect(getItem).not.toHaveBeenCalled();
});

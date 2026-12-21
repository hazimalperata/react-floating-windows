import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from "vitest";
import { Window, WindowManager } from "../../src";
import { DesktopTree } from "../fixtures/desktopTree";

let spy: MockInstance<typeof console.error>;
beforeEach(() => {
  spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  const calls = spy.mock.calls;
  spy.mockRestore();
  expect(calls).toEqual([]);
});

test("a root, a boundary, an open window with its parts and a trigger render on the server", () => {
  const html = renderToString(<DesktopTree />);
  expect(html).toContain("Open notes");
  expect(html).toContain("data-window-surface");
  // The window registers in an effect, so the server output has no frame and no trigger state.
  expect(html).not.toMatch(/data-window="/);
  expect(html).not.toContain("dialog");
  expect(html).not.toContain("aria-expanded");
  expect(html).not.toContain("aria-controls");
});

test("window parts outside a window root throw on the server too", () => {
  expect(() =>
    renderToString(
      <WindowManager.Root>
        <Window.Frame />
      </WindowManager.Root>,
    ),
  ).toThrow("Window.Root");
});

test("a keepMounted window does not render a frame on the server", () => {
  const html = renderToString(
    <WindowManager.Root>
      <WindowManager.Boundary />
      <Window.Root id="a" keepMounted>
        <Window.Frame />
      </Window.Root>
    </WindowManager.Root>,
  );
  expect(html).not.toMatch(/data-window="/);
});

test("a trigger with minimizeTarget renders the same on the server as one without", () => {
  const html = (flag: boolean) =>
    renderToString(
      <WindowManager.Root>
        <WindowManager.Boundary />
        <Window.Root id="a" defaultOpen>
          <Window.Trigger minimizeTarget={flag}>Open</Window.Trigger>
          <Window.Frame />
        </Window.Root>
      </WindowManager.Root>,
    );
  expect(html(true)).toBe(html(false));
});

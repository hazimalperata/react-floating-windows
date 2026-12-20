import { useState, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import { Window } from "../../src";
import { renderDesktop } from "./helpers";

// This file runs the library as a production build does: its development checks are off.
vi.mock("../../src/react/isDevelopment", () => ({
  isDevelopment: () => false,
  LOG_PREFIX: "react-floating-windows:",
  warnOnce: () => undefined,
}));

function Notes({ marker, children }: { marker: string; children?: ReactNode }) {
  return (
    <Window.Root id="a" defaultOpen title={marker}>
      <Window.Frame>
        <p data-testid={marker}>{marker}</p>
      </Window.Frame>
      {children}
    </Window.Root>
  );
}

/** The first root, and a button that unmounts it; then the second root with the same id. */
function Pair() {
  const [first, setFirst] = useState(true);
  return (
    <>
      <button type="button" data-testid="drop-first" onClick={() => setFirst(false)}>
        Drop the first
      </button>
      {first ? <Notes marker="first" /> : null}
      <Notes marker="second">
        <span data-testid="second-child">inside the second root</span>
      </Notes>
    </>
  );
}

describe("a duplicate window id in production", () => {
  test("logs one error, and the second root registers and renders nothing", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const { store } = await renderDesktop(<Pair />);
      await vi.waitFor(() =>
        expect(document.querySelector('[data-testid="first"]')).not.toBeNull(),
      );
      expect(store.getSnapshot().ids).toEqual(["a"]);
      expect(store.getSnapshot().windows.a?.title).toBe("first");
      expect(document.querySelectorAll('[data-window="a"]')).toHaveLength(1);
      expect(document.querySelector('[data-testid="second"]')).toBeNull();
      expect(document.querySelector('[data-testid="second-child"]')).toBeNull();
      const messages = logged.mock.calls.map((call) => call.join(" "));
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('"a"');
      expect(messages[0]).toContain("unique");
    } finally {
      logged.mockRestore();
    }
  });

  test("a duplicate that mounts later leaves the first window as it was, focus included", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const { store, rerender } = await renderDesktop(<Notes marker="first" />);
      await vi.waitFor(() =>
        expect(document.querySelector('[data-testid="first"]')).not.toBeNull(),
      );
      await rerender(
        <>
          <Notes marker="first" />
          <Notes marker="second" />
        </>,
      );
      await vi.waitFor(() => expect(logged).toHaveBeenCalledTimes(1));
      expect(document.querySelector('[data-testid="second"]')).toBeNull();
      expect(document.querySelectorAll('[data-window="a"]')).toHaveLength(1);
      expect(store.getSnapshot().windows.a?.title).toBe("first");
      // Opened again from code, it takes focus into its own frame.
      store.close("a");
      store.open("a");
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(document.querySelector('[data-window="a"]')),
      );
      expect(
        document.activeElement?.contains(document.querySelector('[data-testid="first"]')),
      ).toBe(true);
    } finally {
      logged.mockRestore();
    }
  });

  test("the second root takes over when the first unmounts", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const { store } = await renderDesktop(<Pair />);
      await vi.waitFor(() =>
        expect(document.querySelector('[data-testid="first"]')).not.toBeNull(),
      );
      document.querySelector<HTMLElement>('[data-testid="drop-first"]')?.click();
      await vi.waitFor(() =>
        expect(document.querySelector('[data-testid="second"]')).not.toBeNull(),
      );
      expect(document.querySelector('[data-testid="first"]')).toBeNull();
      expect(document.querySelector('[data-testid="second-child"]')).not.toBeNull();
      expect(store.getSnapshot().ids).toEqual(["a"]);
      expect(store.getSnapshot().windows.a?.title).toBe("second");
      expect(document.querySelectorAll('[data-window="a"]')).toHaveLength(1);
      // Logged once for the id, not again at the takeover.
      expect(logged).toHaveBeenCalledTimes(1);
    } finally {
      logged.mockRestore();
    }
  });
});

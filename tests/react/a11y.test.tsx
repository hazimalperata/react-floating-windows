import axe from "axe-core";
import { flushSync } from "react-dom";
import { describe, expect, test } from "vitest";
import { Window } from "../../src";
import type { ResizeDirection } from "../../src";
import { failOnConsoleError, renderDesktop } from "./helpers";

failOnConsoleError();

const DIRECTIONS: ResizeDirection[] = ["top", "right", "bottom", "left", "bottom-right"];

function Pane({
  id,
  x,
  y,
  ...props
}: { id: string; x: number; y: number } & Partial<React.ComponentProps<typeof Window.Root>>) {
  return (
    <Window.Root
      id={id}
      title={`Window ${id}`}
      defaultOpen
      defaultPosition={{ x, y }}
      defaultSize={{ width: 300, height: 200 }}
      {...props}
    >
      <Window.Frame>
        <Window.TitleBar>
          <Window.Title>Window {id}</Window.Title>
          <Window.Minimize />
          <Window.Maximize />
          <Window.Close />
        </Window.TitleBar>
        <p>Content of {id}</p>
        {DIRECTIONS.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

// The test page is not a full page, so its landmark and heading rules do not apply. Any other
// rule that fails is a finding, not something to switch off.
async function violations() {
  const result = await axe.run(document.body, {
    rules: {
      region: { enabled: false },
      "landmark-one-main": { enabled: false },
      "page-has-heading-one": { enabled: false },
    },
  });
  return result.violations.map((violation) => ({
    id: violation.id,
    nodes: violation.nodes.map((node) => node.html),
  }));
}

describe("axe", () => {
  test("a desktop with two open windows has no violations", async () => {
    await renderDesktop(
      <>
        <Pane id="a" x={50} y={50} />
        <Pane id="b" x={300} y={200} />
      </>,
    );
    await expect.poll(() => document.querySelectorAll("[data-window]").length).toBe(2);
    expect(await violations()).toEqual([]);
  });

  test("with one window minimized and one maximized there are none either", async () => {
    const { store } = await renderDesktop(
      <>
        <Pane id="a" x={50} y={50} />
        <Pane id="b" x={300} y={200} />
      </>,
    );
    await expect.poll(() => document.querySelectorAll("[data-window]").length).toBe(2);
    store.minimize("a");
    store.maximize("b");
    await expect
      .poll(() => document.querySelector('[data-window="a"]')?.getAttribute("data-stage"))
      .toBe("minimized");
    expect(await violations()).toEqual([]);
  });

  test("an exiting window is inert and hidden, so axe finds nothing", async () => {
    const style = document.createElement("style");
    style.textContent =
      "[data-window][data-ending-style] { animation: rfw-out 2000ms linear; } @keyframes rfw-out { to { opacity: 0; } }";
    document.head.append(style);
    try {
      const { store } = await renderDesktop(
        <>
          <Pane id="a" x={20} y={20} />
          <Pane id="b" x={360} y={20} />
        </>,
      );
      await expect.poll(() => document.querySelectorAll("[data-window]").length).toBe(2);
      flushSync(() => store.close("a"));
      expect(document.querySelector('[data-window="a"]')?.hasAttribute("data-ending-style")).toBe(
        true,
      );
      expect(await violations()).toEqual([]);
    } finally {
      style.remove();
    }
  });

  test("a window with no Window.Title still has no violation when the consumer names it", async () => {
    await renderDesktop(
      <Window.Root id="a" defaultOpen>
        <Window.Frame aria-label="Notes">
          <Window.TitleBar>Notes</Window.TitleBar>
        </Window.Frame>
      </Window.Root>,
    );
    await expect.poll(() => document.querySelectorAll("[data-window]").length).toBe(1);
    expect(await violations()).toEqual([]);
  });

  test("the frame is a non-modal dialog with an accessible name", async () => {
    await renderDesktop(<Pane id="a" x={50} y={50} />);
    await expect.poll(() => document.querySelectorAll("[data-window]").length).toBe(1);
    const frame = document.querySelector<HTMLElement>('[data-window="a"]');
    expect(frame?.getAttribute("role")).toBe("dialog");
    expect(frame?.getAttribute("aria-modal")).toBe("false");
    const labelledBy = frame?.getAttribute("aria-labelledby") ?? "";
    expect(document.getElementById(labelledBy)?.textContent).toBe("Window a");
  });
});

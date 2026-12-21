import axe from "axe-core";
import type { ComponentType } from "react";
import { commands, userEvent } from "vitest/browser";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Basic from "../../examples/basic";
import ControlledLayout from "../../examples/controlled-layout";
import KeyboardMenu from "../../examples/keyboard-menu";
import ManagedDesk from "../../examples/manager";
import Motion from "../../examples/motion";
import Persist from "../../examples/persist";
import Styled from "../../examples/styled";
import Taskbar from "../../examples/taskbar";
import { failOnConsoleError, flushFrame, pointer, renderApp } from "./helpers";

failOnConsoleError();

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

const examples: [string, ComponentType, string[]][] = [
  ["basic", Basic, ["notes"]],
  ["styled", Styled, ["notes"]],
  ["motion", Motion, ["notes", "files"]],
  ["taskbar", Taskbar, ["notes", "files"]],
  ["controlled-layout", ControlledLayout, ["notes"]],
  ["persist", Persist, ["notes"]],
  ["keyboard-menu", KeyboardMenu, ["notes"]],
  ["manager", ManagedDesk, ["notes"]],
];

function frameOf(id: string): HTMLElement {
  const node = document.querySelector<HTMLElement>(`[data-window="${id}"]`);
  if (node === null) throw new Error(`no window ${id}`);
  return node;
}

/** Placed, drawn and not hidden: what a person sees. */
function isVisible(id: string): boolean {
  const node = document.querySelector<HTMLElement>(`[data-window="${id}"]`);
  if (node === null) return false;
  const style = getComputedStyle(node);
  const box = node.getBoundingClientRect();
  return style.display !== "none" && style.visibility !== "hidden" && box.width > 0;
}

async function shown(...ids: string[]) {
  await expect.poll(() => ids.every(isVisible)).toBe(true);
}

/** The styled example fades a window in. Colours are measured once that has finished. */
async function animationsDone() {
  await Promise.all(document.getAnimations().map((animation) => animation.finished));
}

/** The window's top-left corner and size, in page pixels. */
function boxOf(id: string) {
  const { left, top, width, height } = frameOf(id).getBoundingClientRect();
  return { left, top, width, height };
}

function titleBarOf(id: string): HTMLElement {
  const bar = frameOf(id).querySelector<HTMLElement>('[tabindex="0"]');
  if (bar === null) throw new Error(`no title bar in ${id}`);
  return bar;
}

function buttonIn(root: ParentNode, name: string): HTMLElement {
  const found = [...root.querySelectorAll<HTMLElement>("button")].find(
    (button) => (button.getAttribute("aria-label") ?? button.textContent) === name,
  );
  if (found === undefined) throw new Error(`no button named ${name}`);
  return found;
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

describe.each(examples)("the %s example", (_name, Example, ids) => {
  test("renders its windows, visible", async () => {
    await renderApp(<Example />);
    await shown(...ids);
    expect(document.querySelectorAll("[data-window]")).toHaveLength(ids.length);
  });

  test("has no accessibility violations", async () => {
    await renderApp(<Example />);
    await shown(...ids);
    await animationsDone();
    expect(await violations()).toEqual([]);
  });
});

describe("example interactions", () => {
  test("basic: dragging the title bar moves the window", async () => {
    await renderApp(<Basic />);
    await shown("notes");
    const before = boxOf("notes");
    const bar = titleBarOf("notes").getBoundingClientRect();
    const start = { x: bar.left + 20, y: bar.top + bar.height / 2 };
    const p = pointer(titleBarOf("notes"));
    p.down(start);
    for (const step of [0.25, 0.5, 1]) {
      p.move({ x: start.x + 60 * step, y: start.y + 40 * step });
      await flushFrame();
    }
    p.up();
    await vi.waitFor(() => {
      const after = boxOf("notes");
      expect(after.left - before.left).toBeCloseTo(60, 0);
      expect(after.top - before.top).toBeCloseTo(40, 0);
    });
  });

  test("basic: the close button closes the window and the trigger opens it again", async () => {
    await renderApp(<Basic />);
    await shown("notes");
    await userEvent.click(buttonIn(frameOf("notes"), "Close"));
    await expect.poll(() => document.querySelector("[data-window]")).toBeNull();
    await userEvent.click(buttonIn(document.body, "Open notes"));
    await shown("notes");
  });

  test("styled: a drag to the left edge shows the snap preview and snaps the window", async () => {
    await renderApp(<Styled />);
    await shown("notes");
    const boundary = document.querySelector<HTMLElement>("[data-window-surface]");
    if (boundary === null) throw new Error("no boundary");
    const area = boundary.getBoundingClientRect();
    const bar = titleBarOf("notes").getBoundingClientRect();
    const start = { x: bar.left + 20, y: bar.top + bar.height / 2 };
    const p = pointer(titleBarOf("notes"));
    p.down(start);
    p.move({ x: start.x - 5, y: start.y });
    await flushFrame();
    p.move({ x: area.left + 2, y: area.top + area.height / 2 });
    await flushFrame();
    await vi.waitFor(() => expect(document.querySelector(".preview")).not.toBeNull());
    p.up();
    await vi.waitFor(() => expect(frameOf("notes").dataset.stage).toBe("snapped"));
    expect(frameOf("notes").dataset.zone).toBe("left");
  });

  test("styled: every corner of the close button reaches the button, and a click there closes the window", async () => {
    await renderApp(<Styled />);
    await shown("notes");
    await animationsDone();
    const close = buttonIn(frameOf("notes"), "Close");
    const box = close.getBoundingClientRect();
    for (const [x, y] of [
      [box.left + 4, box.top + 4],
      [box.right - 4, box.top + 4],
      [box.left + 4, box.bottom - 4],
      [box.right - 4, box.bottom - 4],
    ] as const) {
      expect(document.elementFromPoint(x, y), `at ${x}, ${y}`).toBe(close);
    }
    await userEvent.click(close, { position: { x: box.width - 4, y: 4 } });
    await expect.poll(() => document.querySelector("[data-window]")).toBeNull();
  });

  test("taskbar: its button brings a minimized window back with one click", async () => {
    await renderApp(<Taskbar />);
    await shown("notes", "files");
    await userEvent.click(buttonIn(frameOf("files"), "Minimize"));
    await expect.poll(() => isVisible("files")).toBe(false);
    expect(frameOf("files").dataset.stage).toBe("minimized");

    const nav = document.querySelector("nav");
    if (nav === null) throw new Error("no taskbar");
    await userEvent.click(buttonIn(nav, "Files"));
    await shown("files");
    expect(frameOf("files").dataset.stage).toBe("normal");
    expect(frameOf("files").hasAttribute("data-active")).toBe(true);
  });

  test("taskbar: the button of the active window minimizes it", async () => {
    await renderApp(<Taskbar />);
    await shown("notes", "files");
    const nav = document.querySelector("nav");
    if (nav === null) throw new Error("no taskbar");
    await userEvent.click(buttonIn(nav, "Notes"));
    await expect.poll(() => frameOf("notes").hasAttribute("data-active")).toBe(true);
    await userEvent.click(buttonIn(nav, "Notes"));
    await expect.poll(() => isVisible("notes")).toBe(false);
  });

  test("taskbar: the button of a closed window opens it", async () => {
    await renderApp(<Taskbar />);
    await shown("notes", "files");
    const nav = document.querySelector("nav");
    if (nav === null) throw new Error("no taskbar");
    expect(isVisible("tasks")).toBe(false);
    expect(buttonIn(nav, "Tasks").hasAttribute("data-open")).toBe(false);
    await userEvent.click(buttonIn(nav, "Tasks"));
    await shown("tasks");
    expect(buttonIn(nav, "Tasks").hasAttribute("data-active")).toBe(true);
  });

  test("taskbar: a maximized window stops above the bar, and a minimize lands on the button in it", async () => {
    await renderApp(<Taskbar />);
    await shown("notes", "files");
    const nav = document.querySelector("nav");
    if (nav === null) throw new Error("no taskbar");
    const frame = frameOf("files");
    await userEvent.click(buttonIn(frame, "Maximize"));
    await animationsDone();
    expect(frame.getBoundingClientRect().bottom).toBeCloseTo(nav.getBoundingClientRect().top, 0);

    await userEvent.click(buttonIn(frame, "Minimize"));
    await vi.waitFor(() => expect(frame.dataset.exit).toBe("minimize"));
    // Move every animation of the frame to its last moment, to measure where the exit ends.
    for (const animation of frame.getAnimations()) {
      animation.pause();
      animation.currentTime = Number(animation.effect?.getComputedTiming().endTime ?? 0) - 1;
    }
    const button = buttonIn(nav, "Files").getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    expect(box.left).toBeCloseTo(button.left, 0);
    expect(box.top).toBeCloseTo(button.top, 0);
    expect(box.width).toBeCloseTo(button.width, 0);
    expect(box.height).toBeCloseTo(button.height, 0);
    // The paused animations never finish, so the safety timer ends the exit.
    await expect.poll(() => isVisible("files")).toBe(false);
  });

  test("motion: minimize lands the window on its dock button, and the button brings it back", async () => {
    await renderApp(<Motion />);
    await shown("notes", "files");
    await userEvent.click(buttonIn(frameOf("notes"), "Minimize"));
    await vi.waitFor(() => expect(frameOf("notes").dataset.exit).toBe("minimize"));

    // Move every animation of the frame to its last moment, to measure where the exit ends.
    const frame = frameOf("notes");
    for (const animation of frame.getAnimations()) {
      animation.pause();
      animation.currentTime = Number(animation.effect?.getComputedTiming().endTime ?? 0) - 1;
    }
    const nav = document.querySelector("nav");
    if (nav === null) throw new Error("no dock");
    const button = buttonIn(nav, "Notes").getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    expect(box.left).toBeCloseTo(button.left, 0);
    expect(box.top).toBeCloseTo(button.top, 0);
    expect(box.width).toBeCloseTo(button.width, 0);
    expect(box.height).toBeCloseTo(button.height, 0);

    // The paused animations never finish, so the safety timer ends the exit.
    await expect.poll(() => isVisible("notes")).toBe(false);
    await userEvent.click(buttonIn(nav, "Notes"));
    await shown("notes");
    expect(frameOf("notes").dataset.stage).toBe("normal");
  });

  test("motion: closing fades out, and under reduced motion the window goes at once", async () => {
    await renderApp(<Motion />);
    await shown("notes", "files");
    await userEvent.click(buttonIn(frameOf("notes"), "Close"));
    await flushFrame();
    expect(frameOf("notes").dataset.exit).toBe("close");
    await expect.poll(() => document.querySelector('[data-window="notes"]')).toBeNull();

    await commands.reducedMotion(true);
    try {
      // The test page is narrower than this window's right edge, so a pointer click cannot reach it.
      buttonIn(frameOf("files"), "Close").click();
      await flushFrame();
      expect(document.querySelector('[data-window="files"]')).toBeNull();
    } finally {
      await commands.reducedMotion(false);
    }
  });

  test("controlled-layout: the reset button puts a moved window back", async () => {
    await renderApp(<ControlledLayout />);
    await shown("notes");
    const home = boxOf("notes");
    titleBarOf("notes").focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowDown}");
    await vi.waitFor(() => {
      expect(boxOf("notes").left - home.left).toBeCloseTo(32, 0);
      expect(boxOf("notes").top - home.top).toBeCloseTo(16, 0);
    });
    await userEvent.click(buttonIn(document.body, "Reset layout"));
    await vi.waitFor(() => {
      expect(boxOf("notes").left).toBeCloseTo(home.left, 0);
      expect(boxOf("notes").top).toBeCloseTo(home.top, 0);
    });
  });

  test("persist: the saved position survives a remount", async () => {
    const first = await renderApp(<Persist />);
    await shown("notes");
    const home = boxOf("notes");
    titleBarOf("notes").focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowDown}");
    await vi.waitFor(() => {
      expect(boxOf("notes").left - home.left).toBeCloseTo(32, 0);
      expect(localStorage.getItem("notes-desk")).toContain('"x":56');
    });
    const moved = boxOf("notes");
    await first.unmount();
    expect(document.querySelector("[data-window]")).toBeNull();

    await renderApp(<Persist />);
    await shown("notes");
    expect(boxOf("notes").left).toBeCloseTo(moved.left, 0);
    expect(boxOf("notes").top).toBeCloseTo(moved.top, 0);
  });

  test("keyboard-menu: the Maximize item maximizes the window, and then offers Restore", async () => {
    await renderApp(<KeyboardMenu />);
    await shown("notes");
    await userEvent.click(buttonIn(frameOf("notes"), "Maximize"));
    await vi.waitFor(() => expect(frameOf("notes").dataset.stage).toBe("maximized"));
    await userEvent.click(buttonIn(frameOf("notes"), "Restore"));
    await vi.waitFor(() => expect(frameOf("notes").dataset.stage).toBe("normal"));
  });

  test("keyboard-menu: Maximize and Snap are announced, as the hook actions are not", async () => {
    await renderApp(<KeyboardMenu />);
    await shown("notes");
    const live = () => document.querySelector("[role=status]")?.textContent;
    await userEvent.click(buttonIn(frameOf("notes"), "Snap right"));
    await expect.poll(live).toBe("Snapped to the right side");
    await userEvent.click(buttonIn(frameOf("notes"), "Maximize"));
    await expect.poll(live).toBe("Maximized");
  });

  test("manager: a button outside the root opens the window again after it is closed", async () => {
    await renderApp(<ManagedDesk />);
    await shown("notes");
    await userEvent.click(buttonIn(frameOf("notes"), "Close"));
    await expect.poll(() => document.querySelector("[data-window]")).toBeNull();
    await userEvent.click(buttonIn(document.body, "Open notes"));
    await shown("notes");
  });

  test("manager: the store outlives the root, so a window comes back where it was", async () => {
    const first = await renderApp(<ManagedDesk />);
    await shown("notes");
    const home = boxOf("notes");
    titleBarOf("notes").focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowDown}");
    await vi.waitFor(() => expect(boxOf("notes").left - home.left).toBeCloseTo(32, 0));
    const moved = boxOf("notes");
    await first.unmount();
    expect(document.querySelector("[data-window]")).toBeNull();

    await renderApp(<ManagedDesk />);
    await shown("notes");
    expect(boxOf("notes").left).toBeCloseTo(moved.left, 0);
    expect(boxOf("notes").top).toBeCloseTo(moved.top, 0);
  });

  test("keyboard-menu: Move right and Snap left work without dragging", async () => {
    await renderApp(<KeyboardMenu />);
    await shown("notes");
    const before = boxOf("notes");
    await userEvent.click(buttonIn(frameOf("notes"), "Move right"));
    await vi.waitFor(() => expect(boxOf("notes").left - before.left).toBeCloseTo(24, 0));
    await userEvent.click(buttonIn(frameOf("notes"), "Snap left"));
    await vi.waitFor(() => expect(frameOf("notes").dataset.zone).toBe("left"));
  });
});

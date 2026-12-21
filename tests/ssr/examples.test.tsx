import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from "vitest";
import core from "../../examples/core";
import Basic from "../../examples/basic";
import ControlledLayout from "../../examples/controlled-layout";
import KeyboardMenu from "../../examples/keyboard-menu";
import ManagedDesk from "../../examples/manager";
import Motion from "../../examples/motion";
import Persist from "../../examples/persist";
import Styled from "../../examples/styled";
import Taskbar from "../../examples/taskbar";

let spy: MockInstance<typeof console.error>;
beforeEach(() => {
  spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  const calls = spy.mock.calls;
  spy.mockRestore();
  expect(calls).toEqual([]);
});

const examples: [string, ComponentType][] = [
  ["basic", Basic],
  ["styled", Styled],
  ["motion", Motion],
  ["taskbar", Taskbar],
  ["controlled-layout", ControlledLayout],
  ["persist", Persist],
  ["keyboard-menu", KeyboardMenu],
  ["manager", ManagedDesk],
];

test.each(examples)("the %s example renders on the server without an error", (_name, Example) => {
  const html = renderToString(<Example />);
  expect(html).toContain("data-window-surface");
  // Windows register in an effect, so the server output holds no frame.
  expect(html).not.toMatch(/data-window="/);
});

test("the core example moves a window and reports its new rectangle, with no React involved", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  try {
    core();
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ x: 40, y: 40 }));
  } finally {
    log.mockRestore();
  }
});

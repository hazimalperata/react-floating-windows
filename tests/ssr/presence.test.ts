import { expect, test, vi } from "vitest";
import { waitForExit } from "../../src/react/window/presence";

// jsdom and happy-dom may lack the Web Animations API. Node has no element at all, so a bare
// object stands in for one without `getAnimations`.
test("an exit ends at once where the Web Animations API is missing", () => {
  const done = vi.fn();
  const settle = vi.fn((run: () => void) => run());
  const stop = waitForExit({} as Element, done, settle);
  expect(done).toHaveBeenCalledTimes(1);
  expect(settle).not.toHaveBeenCalled();
  expect(() => stop()).not.toThrow();
});

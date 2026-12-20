import { describe, expect, it } from "vitest";
import { DEFAULT_MIN_SIZE, DEFAULT_SNAP } from "../../src/core/types";

describe("core defaults", () => {
  it("snaps within 12 pixels by default", () => {
    expect(DEFAULT_SNAP.threshold).toBe(12);
  });

  it("keeps a window at least 120 by 80", () => {
    expect(DEFAULT_MIN_SIZE).toEqual({ width: 120, height: 80 });
  });
});

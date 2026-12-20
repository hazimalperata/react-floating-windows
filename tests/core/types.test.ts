import { describe, expect, it } from "vitest";
import { DEFAULT_MIN_SIZE, DEFAULT_SNAP, DEFAULT_ZONE_SPLIT } from "../../src/core/types";

describe("core defaults", () => {
  it("snaps within 12 pixels by default", () => {
    expect(DEFAULT_SNAP.threshold).toBe(12);
  });

  it("links the resize of snapped windows by default", () => {
    expect(DEFAULT_SNAP.linkedResize).toBe(true);
  });

  it("keeps a window at least 120 by 80", () => {
    expect(DEFAULT_MIN_SIZE).toEqual({ width: 120, height: 80 });
  });

  it("puts every line between the snap zones at the middle", () => {
    expect(DEFAULT_ZONE_SPLIT).toEqual({ x: 0.5, yLeft: 0.5, yRight: 0.5 });
  });
});

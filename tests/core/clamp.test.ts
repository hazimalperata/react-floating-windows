import { describe, expect, it } from "vitest";
import { clampRect, clampSize, normalizeLimits } from "../../src/core/geometry/clamp";
import type { Rect, Size } from "../../src/core/types";

const L = normalizeLimits();
const B: Size = { width: 800, height: 600 };

describe("normalizeLimits", () => {
  it("fills the default minimum and no maximum", () => {
    expect(L).toEqual({
      minSize: { width: 120, height: 80 },
      maxSize: { width: Infinity, height: Infinity },
    });
  });
});

describe("clampSize", () => {
  const cases: [string, Size, ReturnType<typeof normalizeLimits>, Size][] = [
    ["size below min", { width: 50, height: 50 }, L, { width: 120, height: 80 }],
    [
      "size above max",
      { width: 900, height: 100 },
      normalizeLimits({ maxSize: { width: 500, height: 500 } }),
      { width: 500, height: 100 },
    ],
    [
      "min larger than max",
      { width: 10, height: 10 },
      normalizeLimits({
        minSize: { width: 300, height: 200 },
        maxSize: { width: 100, height: 100 },
      }),
      { width: 300, height: 200 },
    ],
    [
      "aspect ratio 2",
      { width: 400, height: 999 },
      normalizeLimits({ aspectRatio: 2 }),
      { width: 400, height: 200 },
    ],
  ];

  it.each(cases)("%s", (_name, size, limits, expected) => {
    expect(clampSize(size, limits)).toEqual(expected);
  });
});

describe("clampRect", () => {
  const cases: [string, Rect, Size, "full" | "titlebar", Partial<Rect>][] = [
    [
      "full, left overflow",
      { x: -20, y: 10, width: 200, height: 100 },
      B,
      "full",
      { x: 0, y: 10, width: 200, height: 100 },
    ],
    [
      "full, bottom-right overflow",
      { x: 700, y: 550, width: 200, height: 100 },
      B,
      "full",
      { x: 600, y: 500, width: 200, height: 100 },
    ],
    [
      "full, wider than bounds",
      { x: 50, y: 50, width: 1000, height: 100 },
      B,
      "full",
      { x: 0, y: 50, width: 800, height: 100 },
    ],
    [
      "full, bounds smaller than min",
      { x: 30, y: 30, width: 200, height: 100 },
      { width: 100, height: 50 },
      "full",
      { x: 0, y: 0, width: 120, height: 80 },
    ],
    [
      "titlebar, far left and above",
      { x: -500, y: -40, width: 200, height: 100 },
      B,
      "titlebar",
      { x: -136, y: 0, width: 200, height: 100 },
    ],
    [
      "titlebar, far right and below",
      { x: 900, y: 900, width: 200, height: 100 },
      B,
      "titlebar",
      { x: 736, y: 568, width: 200, height: 100 },
    ],
    [
      "unmeasured bounds",
      { x: 40, y: 40, width: 200, height: 100 },
      { width: 0, height: 0 },
      "full",
      { x: 40, y: 40, width: 200, height: 100 },
    ],
    [
      "inside already",
      { x: 10, y: 20, width: 200, height: 100 },
      B,
      "full",
      { x: 10, y: 20, width: 200, height: 100 },
    ],
  ];

  it.each(cases)("%s", (_name, rect, bounds, mode, expected) => {
    expect(clampRect(rect, bounds, mode, L)).toEqual(expected);
  });

  const ratioCases: [string, Rect, number, Rect][] = [
    [
      "ratio 2, width-bound",
      { x: 0, y: 0, width: 1000, height: 500 },
      2,
      { x: 0, y: 0, width: 800, height: 400 },
    ],
    [
      "ratio 2, larger than both bounds",
      { x: 0, y: 0, width: 1400, height: 700 },
      2,
      { x: 0, y: 0, width: 800, height: 400 },
    ],
    [
      "ratio 1, height-bound",
      { x: 0, y: 0, width: 700, height: 700 },
      1,
      { x: 0, y: 0, width: 600, height: 600 },
    ],
  ];

  it.each(ratioCases)(
    "keeps the aspect ratio when shrinking to the bounds: %s",
    (_n, rect, ratio, expected) => {
      expect(clampRect(rect, B, "full", normalizeLimits({ aspectRatio: ratio }))).toEqual(expected);
    },
  );

  it("does not mutate the rectangle it is given", () => {
    const rect = { x: -20, y: 10, width: 200, height: 100 };
    clampRect(rect, B, "full", L);
    expect(rect).toEqual({ x: -20, y: 10, width: 200, height: 100 });
  });
});

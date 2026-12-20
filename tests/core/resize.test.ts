import { describe, expect, it } from "vitest";
import { normalizeLimits } from "../../src/core/geometry/clamp";
import { resizeRect } from "../../src/core/geometry/resize";
import type { Point, Rect, ResizeDirection, Size, SizeLimits } from "../../src/core/types";

const S: Rect = { x: 100, y: 100, width: 300, height: 200 };
const L = normalizeLimits();
const B: Size = { width: 800, height: 600 };
const RATIO = normalizeLimits({ aspectRatio: 2 });
const MAX_WIDTH = normalizeLimits({ maxSize: { width: 500, height: Infinity } });

type Row<Expected> = [string, ResizeDirection, Point, SizeLimits, Size | undefined, Expected];

describe("resizeRect", () => {
  const fullRows: Row<Rect>[] = [
    ["right", "right", { x: 50, y: 0 }, L, undefined, { x: 100, y: 100, width: 350, height: 200 }],
    ["left", "left", { x: 50, y: 0 }, L, undefined, { x: 150, y: 100, width: 250, height: 200 }],
    [
      "left to the minimum",
      "left",
      { x: 250, y: 0 },
      L,
      undefined,
      { x: 280, y: 100, width: 120, height: 200 },
    ],
    [
      "top to the minimum",
      "top",
      { x: 0, y: 150 },
      L,
      undefined,
      { x: 100, y: 220, width: 300, height: 80 },
    ],
    [
      "top-left",
      "top-left",
      { x: -20, y: -30 },
      L,
      undefined,
      { x: 80, y: 70, width: 320, height: 230 },
    ],
    [
      "bottom-right to the minimum",
      "bottom-right",
      { x: -500, y: -500 },
      L,
      undefined,
      { x: 100, y: 100, width: 120, height: 80 },
    ],
    [
      "right with ratio",
      "right",
      { x: 100, y: 0 },
      RATIO,
      undefined,
      { x: 100, y: 100, width: 400, height: 200 },
    ],
    [
      "bottom with ratio",
      "bottom",
      { x: 0, y: 50 },
      RATIO,
      undefined,
      { x: 100, y: 100, width: 500, height: 250 },
    ],
    [
      "top-left with ratio",
      "top-left",
      { x: -100, y: 0 },
      RATIO,
      undefined,
      { x: 0, y: 100, width: 400, height: 200 },
    ],
    ["no movement", "right", { x: 0, y: 0 }, L, undefined, S],
  ];

  it.each(fullRows)("%s", (_name, direction, delta, limits, bounds, expected) => {
    expect(resizeRect(S, direction, delta, limits, bounds)).toEqual(expected);
  });

  // The brief names only the fields that matter for these rows.
  const partialRows: Row<Partial<Rect>>[] = [
    ["right capped by max width", "right", { x: 1000, y: 0 }, MAX_WIDTH, undefined, { width: 500 }],
    ["right capped by bounds", "right", { x: 1000, y: 0 }, L, B, { width: 700 }],
    ["left capped by bounds", "left", { x: -500, y: 0 }, L, B, { x: 0, width: 400 }],
    ["top capped by bounds", "top", { x: 0, y: -500 }, L, B, { y: 0, height: 300 }],
    ["bottom capped by bounds", "bottom", { x: 0, y: 1000 }, L, B, { height: 500 }],
    [
      "bottom-right with ratio",
      "bottom-right",
      { x: 100, y: 10 },
      RATIO,
      undefined,
      { width: 400, height: 200 },
    ],
    [
      "right with ratio and bounds",
      "right",
      { x: 1000, y: 0 },
      RATIO,
      B,
      { width: 700, height: 350 },
    ],
  ];

  it.each(partialRows)("%s", (_name, direction, delta, limits, bounds, expected) => {
    expect(resizeRect(S, direction, delta, limits, bounds)).toMatchObject(expected);
  });

  it("leaves the height alone when only the right edge is dragged from below the bounds room", () => {
    const start = { x: 100, y: 500, width: 300, height: 200 };
    expect(resizeRect(start, "right", { x: 50, y: 0 }, L, B)).toEqual({
      x: 100,
      y: 500,
      width: 350,
      height: 200,
    });
  });

  it("leaves the width alone when only the bottom edge is dragged from beyond the bounds room", () => {
    const start = { x: 700, y: 100, width: 300, height: 200 };
    expect(resizeRect(start, "bottom", { x: 0, y: 50 }, L, B)).toEqual({
      x: 700,
      y: 100,
      width: 300,
      height: 250,
    });
  });

  it("does not mutate the start rectangle", () => {
    const start = { ...S };
    resizeRect(start, "top-left", { x: -20, y: -30 }, L);
    expect(start).toEqual(S);
  });
});

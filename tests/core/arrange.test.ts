import { describe, expect, it } from "vitest";
import { cascadePosition, tileRects } from "../../src/core/geometry/arrange";
import type { Rect, Size } from "../../src/core/types";

const B: Size = { width: 800, height: 600 };
const SIZE: Size = { width: 400, height: 300 };

describe("cascadePosition", () => {
  const cases: [string, number, Size, { x: number; y: number }][] = [
    ["first window", 0, SIZE, { x: 32, y: 32 }],
    ["second window", 1, SIZE, { x: 64, y: 64 }],
    ["wraps after nine steps", 9, SIZE, { x: 32, y: 32 }],
    ["last step before the wrap", 8, SIZE, { x: 288, y: 288 }],
    ["size larger than the bounds", 0, { width: 900, height: 700 }, { x: 0, y: 0 }],
    ["size equal to the bounds", 0, { width: 800, height: 600 }, { x: 0, y: 0 }],
    ["less room than one step", 0, { width: 780, height: 300 }, { x: 0, y: 0 }],
    ["exactly one step of room", 0, { width: 768, height: 300 }, { x: 32, y: 32 }],
    ["a negative index counts as the first", -1, SIZE, { x: 32, y: 32 }],
  ];

  it.each(cases)("%s", (_name, index, size, expected) => {
    expect(cascadePosition(index, size, B, 32)).toEqual(expected);
  });

  it("returns the origin for an offset of 0", () => {
    expect(cascadePosition(3, SIZE, B, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe("tileRects", () => {
  const cases: [string, number, number | undefined, Rect[]][] = [
    ["no windows", 0, undefined, []],
    ["one window fills the bounds", 1, undefined, [{ x: 0, y: 0, width: 800, height: 600 }]],
    [
      "two windows side by side",
      2,
      undefined,
      [
        { x: 0, y: 0, width: 400, height: 600 },
        { x: 400, y: 0, width: 400, height: 600 },
      ],
    ],
    [
      "three windows, the last row stretches",
      3,
      undefined,
      [
        { x: 0, y: 0, width: 400, height: 300 },
        { x: 400, y: 0, width: 400, height: 300 },
        { x: 0, y: 300, width: 800, height: 300 },
      ],
    ],
    [
      "four windows in a grid",
      4,
      undefined,
      [
        { x: 0, y: 0, width: 400, height: 300 },
        { x: 400, y: 0, width: 400, height: 300 },
        { x: 0, y: 300, width: 400, height: 300 },
        { x: 400, y: 300, width: 400, height: 300 },
      ],
    ],
    [
      "a gap goes between cells only",
      2,
      10,
      [
        { x: 0, y: 0, width: 395, height: 600 },
        { x: 405, y: 0, width: 395, height: 600 },
      ],
    ],
  ];

  it.each(cases)("%s", (_name, count, gap, expected) => {
    expect(tileRects(count, B, gap)).toEqual(expected);
  });

  it("never returns a negative size when the gap is wider than the surface", () => {
    for (const rect of tileRects(2, B, 900)) {
      expect(rect.width).toBe(0);
      expect(rect.height).toBe(600);
    }
  });

  it("keeps every cell inside the surface when the gap is wider than it", () => {
    for (const count of [2, 3, 5]) {
      for (const rect of tileRects(count, B, 5000)) {
        expect(rect.x + rect.width).toBeLessThanOrEqual(B.width);
        expect(rect.y + rect.height).toBeLessThanOrEqual(B.height);
      }
    }
  });

  it.each([NaN, -5, Infinity, -Infinity])("counts a gap of %s as 0", (gap) => {
    expect(tileRects(2, B, gap)).toEqual(tileRects(2, B, 0));
  });
});

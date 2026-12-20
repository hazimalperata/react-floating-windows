import { describe, expect, it } from "vitest";
import { snapMove, snapResize } from "../../src/core/geometry/snap";
import { DEFAULT_SNAP } from "../../src/core/types";
import type { Rect, ResizeDirection, Size, SnapOptions } from "../../src/core/types";

const B: Size = { width: 800, height: 600 };
const opts = (o: Partial<SnapOptions> = {}): SnapOptions => ({ ...DEFAULT_SNAP, ...o });
const OTHER: Rect = { x: 300, y: 100, width: 200, height: 200 };

describe("snapMove", () => {
  const cases: [string, Partial<SnapOptions>, Rect[], Rect, Partial<Rect>][] = [
    [
      "all off",
      {},
      [],
      { x: 7, y: 7, width: 200, height: 100 },
      { x: 7, y: 7, width: 200, height: 100 },
    ],
    [
      "edges, near the left edge",
      { edges: true },
      [],
      { x: 7, y: 300, width: 200, height: 100 },
      { x: 0, y: 300 },
    ],
    [
      "edges, near the right and bottom edges",
      { edges: true },
      [],
      { x: 595, y: 495, width: 200, height: 100 },
      { x: 600, y: 500 },
    ],
    [
      "edges, out of range",
      { edges: true },
      [],
      { x: 20, y: 300, width: 200, height: 100 },
      { x: 20, y: 300 },
    ],
    ["grid", { grid: 20 }, [], { x: 33, y: 47, width: 200, height: 100 }, { x: 40, y: 40 }],
    [
      "edges win over the grid on their own axis",
      { edges: true, grid: 20 },
      [],
      { x: 7, y: 47, width: 200, height: 100 },
      { x: 0, y: 40 },
    ],
    [
      "windows, left edge to the right edge of another",
      { windows: true },
      [OTHER],
      { x: 508, y: 150, width: 100, height: 100 },
      { x: 500, y: 150 },
    ],
    [
      "windows, right edge to the left edge of another",
      { windows: true },
      [OTHER],
      { x: 195, y: 150, width: 100, height: 100 },
      { x: 200, y: 150 },
    ],
    [
      "windows, both axes",
      { windows: true },
      [OTHER],
      { x: 508, y: 106, width: 100, height: 100 },
      { x: 500, y: 100 },
    ],
    [
      "windows, too far apart on the other axis",
      { windows: true },
      [OTHER],
      { x: 508, y: 400, width: 100, height: 100 },
      { x: 508, y: 400 },
    ],
    [
      "windows are ignored when the option is off",
      {},
      [OTHER],
      { x: 508, y: 150, width: 100, height: 100 },
      { x: 508, y: 150 },
    ],
    [
      "the nearest candidate wins",
      { edges: true, windows: true },
      [{ x: 4, y: 100, width: 50, height: 50 }],
      { x: 7, y: 120, width: 100, height: 100 },
      { x: 4, y: 120 },
    ],
  ];

  it.each(cases)("%s", (_name, options, others, rect, expected) => {
    const result = snapMove(rect, { bounds: B, others, options: opts(options) });
    expect(result).toEqual({ ...rect, ...expected });
  });

  it.each([null, 0, -5, NaN, Infinity, -Infinity])("treats a grid of %s as no grid", (grid) => {
    const rect = { x: 33, y: 47, width: 200, height: 100 };
    expect(snapMove(rect, { bounds: B, others: [], options: opts({ grid }) })).toEqual(rect);
  });

  it("does not snap a resize onto the whole surface for a grid that overflows", () => {
    const rect = { x: 100, y: 100, width: 300, height: 200 };
    const options = opts({ grid: 1e-320 });
    expect(snapResize(rect, "right", { bounds: B, others: [], options })).toEqual(rect);
    expect(snapResize(rect, "left", { bounds: B, others: [], options })).toEqual(rect);
    expect(snapMove(rect, { bounds: B, others: [], options })).toEqual(rect);
  });

  it("does not mutate the rectangle it is given", () => {
    const rect = { x: 7, y: 300, width: 200, height: 100 };
    snapMove(rect, { bounds: B, others: [], options: opts({ edges: true }) });
    expect(rect).toEqual({ x: 7, y: 300, width: 200, height: 100 });
  });
});

describe("snapResize", () => {
  const cases: [string, Partial<SnapOptions>, Rect[], ResizeDirection, Rect, Rect][] = [
    [
      "windows, right edge",
      { windows: true },
      [{ x: 400, y: 100, width: 200, height: 200 }],
      "right",
      { x: 100, y: 100, width: 293, height: 200 },
      { x: 100, y: 100, width: 300, height: 200 },
    ],
    [
      "grid, bottom-right",
      { grid: 20 },
      [],
      "bottom-right",
      { x: 100, y: 100, width: 293, height: 187 },
      { x: 100, y: 100, width: 300, height: 180 },
    ],
    [
      "edges, left edge keeps the right edge fixed",
      { edges: true },
      [],
      "left",
      { x: 7, y: 100, width: 300, height: 200 },
      { x: 0, y: 100, width: 307, height: 200 },
    ],
    [
      "edges, the edge that is not moving does not snap",
      { edges: true },
      [],
      "right",
      { x: 7, y: 100, width: 300, height: 200 },
      { x: 7, y: 100, width: 300, height: 200 },
    ],
    [
      "windows, a window far away on the other axis does not pull the edge",
      { windows: true },
      [{ x: 400, y: 400, width: 200, height: 100 }],
      "right",
      { x: 100, y: 100, width: 293, height: 200 },
      { x: 100, y: 100, width: 293, height: 200 },
    ],
    [
      "windows, a window just within the threshold on the other axis does",
      { windows: true },
      [{ x: 400, y: 312, width: 200, height: 100 }],
      "right",
      { x: 100, y: 100, width: 293, height: 200 },
      { x: 100, y: 100, width: 300, height: 200 },
    ],
    [
      "edges, top-left snaps both leading edges",
      { edges: true },
      [],
      "top-left",
      { x: 5, y: 4, width: 300, height: 200 },
      { x: 0, y: 0, width: 305, height: 204 },
    ],
  ];

  it.each(cases)("%s", (_name, options, others, direction, rect, expected) => {
    const result = snapResize(rect, direction, { bounds: B, others, options: opts(options) });
    expect(result).toEqual(expected);
  });

  const keptCases: [string, Partial<SnapOptions>, ResizeDirection, Rect][] = [
    [
      "a line past the fixed opposite edge",
      { edges: true },
      "left",
      { x: 790, y: 100, width: 5, height: 200 },
    ],
    [
      "a grid line that would collapse the width",
      { grid: 20 },
      "left",
      { x: 95, y: 100, width: 5, height: 200 },
    ],
    [
      "a trailing edge that would land before the start",
      { edges: true },
      "right",
      { x: 5, y: 100, width: 4, height: 200 },
    ],
  ];

  it.each(keptCases)("discards %s", (_name, options, direction, rect) => {
    const result = snapResize(rect, direction, { bounds: B, others: [], options: opts(options) });
    expect(result).toEqual(rect);
  });
});

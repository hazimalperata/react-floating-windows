import { describe, expect, it } from "vitest";
import { dropTargetAt, zoneRect } from "../../src/core/geometry/zones";
import type { DropTarget, Point, Rect, Size, SnapZone } from "../../src/core/types";

const B: Size = { width: 800, height: 600 };

describe("dropTargetAt", () => {
  const cases: [string, Point, DropTarget | null][] = [
    ["left edge, middle", { x: 5, y: 300 }, "left"],
    ["left edge, top quarter", { x: 5, y: 100 }, "top-left"],
    ["left edge, bottom quarter", { x: 5, y: 500 }, "bottom-left"],
    ["right edge, middle", { x: 795, y: 300 }, "right"],
    ["right edge, top quarter", { x: 795, y: 10 }, "top-right"],
    ["top edge", { x: 400, y: 5 }, "maximize"],
    ["middle of the surface", { x: 400, y: 300 }, null],
    ["bottom edge gives nothing", { x: 400, y: 598 }, null],
    ["exactly at the threshold counts", { x: 12, y: 300 }, "left"],
    ["just past the threshold does not", { x: 13, y: 300 }, null],
    ["a quarter boundary is not a corner", { x: 5, y: 150 }, "left"],
    ["the three-quarter boundary is not a corner either", { x: 5, y: 450 }, "left"],
    ["just below it is", { x: 5, y: 451 }, "bottom-left"],
  ];

  it.each(cases)("%s", (_name, pointer, expected) => {
    expect(dropTargetAt(pointer, B, 12)).toBe(expected);
  });

  it("returns null when the bounds are not measured", () => {
    expect(dropTargetAt({ x: 0, y: 0 }, { width: 0, height: 0 }, 12)).toBeNull();
  });
});

describe("zoneRect", () => {
  const cases: [SnapZone, Size, Rect][] = [
    ["left", B, { x: 0, y: 0, width: 400, height: 600 }],
    ["right", B, { x: 400, y: 0, width: 400, height: 600 }],
    ["top-right", B, { x: 400, y: 0, width: 400, height: 300 }],
    ["bottom-left", B, { x: 0, y: 300, width: 400, height: 300 }],
    ["left", { width: 801, height: 601 }, { x: 0, y: 0, width: 400, height: 601 }],
    ["right", { width: 801, height: 601 }, { x: 400, y: 0, width: 401, height: 601 }],
    ["top-left", { width: 801, height: 601 }, { x: 0, y: 0, width: 400, height: 300 }],
    ["bottom-right", { width: 801, height: 601 }, { x: 400, y: 300, width: 401, height: 301 }],
  ];

  it.each(cases)("%s in %o", (zone, bounds, expected) => {
    expect(zoneRect(zone, bounds)).toEqual(expected);
  });
});

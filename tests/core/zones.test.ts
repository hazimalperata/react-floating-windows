import { describe, expect, it } from "vitest";
import { normalizeLimits } from "../../src/core/geometry/clamp";
import {
  dragLines,
  dropTargetAt,
  lineRange,
  linkedLines,
  placeLine,
  resizeLines,
  zoneLines,
  zoneRect,
  type ZoneHolder,
} from "../../src/core/geometry/zones";
import {
  DEFAULT_ZONE_SPLIT,
  type DropTarget,
  type Point,
  type Rect,
  type ResizeDirection,
  type Size,
  type SnapZone,
} from "../../src/core/types";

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
    expect(zoneRect(zone, bounds, DEFAULT_ZONE_SPLIT)).toEqual(expected);
  });

  const W: Size = { width: 1000, height: 600 };
  const r = (x: number, y: number, width: number, height: number): Rect => ({
    x,
    y,
    width,
    height,
  });

  it("cuts the halves at the vertical line", () => {
    const split = { x: 0.6, yLeft: 0.5, yRight: 0.5 };
    expect(zoneRect("left", W, split)).toEqual(r(0, 0, 600, 600));
    expect(zoneRect("right", W, split)).toEqual(r(600, 0, 400, 600));
  });

  it("cuts each side's quarters at that side's line", () => {
    const split = { x: 0.6, yLeft: 0.25, yRight: 0.7 };
    expect(zoneRect("top-left", W, split)).toEqual(r(0, 0, 600, 150));
    expect(zoneRect("bottom-left", W, split)).toEqual(r(0, 150, 600, 450));
    expect(zoneRect("top-right", W, split)).toEqual(r(600, 0, 400, 420));
    expect(zoneRect("bottom-right", W, split)).toEqual(r(600, 420, 400, 180));
  });

  it("rounds the line down and gives the odd pixel to the right", () => {
    const split = { x: 0.3, yLeft: 0.5, yRight: 0.5 };
    const odd = { width: 801, height: 601 };
    expect(zoneRect("left", odd, split)).toEqual(r(0, 0, 240, 601));
    expect(zoneRect("right", odd, split)).toEqual(r(240, 0, 561, 601));
  });

  it("keeps the odd pixel on the right when the line is a true half pixel", () => {
    const split = { x: 0.5, yLeft: 0.5, yRight: 0.5 };
    expect(zoneRect("left", { width: 801, height: 600 }, split)).toEqual(r(0, 0, 400, 600));
    expect(zoneRect("right", { width: 801, height: 600 }, split)).toEqual(r(400, 0, 401, 600));
  });

  it("does not round a position that is only almost whole up: 459.9 pixels floor to 459", () => {
    const split = { x: 459.9 / 800, yLeft: 0.5, yRight: 0.5 };
    expect(zoneRect("left", { width: 800, height: 600 }, split)).toEqual(r(0, 0, 459, 600));
  });

  it.each([800, 801, 1366, 1920])(
    "gives back every whole vertical line position of %i pixels",
    (length) => {
      const failing: number[] = [];
      for (let p = 1; p < length; p++) {
        const split = { ...DEFAULT_ZONE_SPLIT, x: p / length };
        const left = zoneRect("left", { width: length, height: 600 }, split);
        const right = zoneRect("right", { width: length, height: 600 }, split);
        if (left.width !== p || right.x !== p || right.width !== length - p) failing.push(p);
      }
      expect(failing).toEqual([]);
    },
  );

  it.each([600, 601, 768, 1080])(
    "gives back every whole horizontal line position of %i pixels",
    (length) => {
      const failing: string[] = [];
      for (let p = 1; p < length; p++) {
        const size = { width: 800, height: length };
        const l = zoneRect("top-left", size, { ...DEFAULT_ZONE_SPLIT, yLeft: p / length });
        const lb = zoneRect("bottom-left", size, { ...DEFAULT_ZONE_SPLIT, yLeft: p / length });
        const rt = zoneRect("top-right", size, { ...DEFAULT_ZONE_SPLIT, yRight: p / length });
        const rb = zoneRect("bottom-right", size, { ...DEFAULT_ZONE_SPLIT, yRight: p / length });
        if (l.height !== p || lb.y !== p || lb.height !== length - p) failing.push(`left ${p}`);
        if (rt.height !== p || rb.y !== p || rb.height !== length - p) failing.push(`right ${p}`);
      }
      expect(failing).toEqual([]);
    },
  );

  it.each([799, 800, 801])("leaves no gap between the halves of %i pixels", (width) => {
    for (const x of [0.3, 0.5, 0.61]) {
      const split = { x, yLeft: 0.5, yRight: 0.5 };
      const left = zoneRect("left", { width, height: 600 }, split);
      const right = zoneRect("right", { width, height: 600 }, split);
      expect(left.width + right.width).toBe(width);
      expect(right.x).toBe(left.width);
    }
  });

  it.each([599, 600, 601])("leaves no gap between the quarters of %i pixels", (height) => {
    for (const left of [0.3, 0.5, 0.61]) {
      const split = { x: 0.5, yLeft: left, yRight: 0.5 };
      const top = zoneRect("top-left", { width: 800, height }, split);
      const bottom = zoneRect("bottom-left", { width: 800, height }, split);
      expect(top.height + bottom.height).toBe(height);
      expect(bottom.y).toBe(top.height);
    }
  });
});

describe("zoneLines", () => {
  it.each([
    ["left", ["x"]],
    ["right", ["x"]],
    ["top-left", ["x", "yLeft"]],
    ["bottom-left", ["x", "yLeft"]],
    ["top-right", ["x", "yRight"]],
    ["bottom-right", ["x", "yRight"]],
  ] as const)("%s touches %j", (zone, lines) => {
    expect(zoneLines(zone)).toEqual(lines);
  });
});

describe("lineRange", () => {
  const W: Size = { width: 1000, height: 600 };
  const holder = (
    zone: SnapZone,
    limits: Parameters<typeof normalizeLimits>[0] = {},
  ): ZoneHolder => ({
    id: zone,
    zone,
    limits: normalizeLimits(limits),
  });

  it("intersects what the windows on both sides allow", () => {
    const holders = [
      holder("left"),
      holder("right", {
        minSize: { width: 200, height: 80 },
        maxSize: { width: 450, height: 10000 },
      }),
    ];
    // The line stands at 500, below the range, so the range is widened down to it.
    expect(lineRange("x", W, DEFAULT_ZONE_SPLIT, holders)).toEqual({ lo: 500, hi: 800 });
    expect(lineRange("x", W, { ...DEFAULT_ZONE_SPLIT, x: 0.6 }, holders)).toEqual({
      lo: 550,
      hi: 800,
    });
  });

  it("counts a side without a window as one with the default minimum", () => {
    expect(lineRange("x", W, DEFAULT_ZONE_SPLIT, [holder("left")])).toEqual({ lo: 120, hi: 880 });
    expect(lineRange("yLeft", W, DEFAULT_ZONE_SPLIT, [])).toEqual({ lo: 80, hi: 520 });
  });

  it("is null when the limits leave no room", () => {
    const holders = [
      holder("left", { minSize: { width: 700, height: 80 } }),
      holder("right", { minSize: { width: 400, height: 80 } }),
    ];
    expect(lineRange("x", W, DEFAULT_ZONE_SPLIT, holders)).toBeNull();
  });

  it("is widened to the line's current position", () => {
    const holders = [holder("left", { maxSize: { width: 300, height: 10000 } })];
    expect(lineRange("x", W, DEFAULT_ZONE_SPLIT, holders)).toEqual({ lo: 120, hi: 500 });
  });

  it("is null while the surface is not measured", () => {
    expect(lineRange("x", { width: 0, height: 0 }, DEFAULT_ZONE_SPLIT, [])).toBeNull();
  });
});

describe("placeLine", () => {
  const W: Size = { width: 1000, height: 600 };
  const both: ZoneHolder[] = (["left", "right"] as const).map((zone) => ({
    id: zone,
    zone,
    limits: normalizeLimits(),
  }));

  it("places a line inside its range at the fraction itself", () => {
    expect(placeLine(DEFAULT_ZONE_SPLIT, "x", 0.6, W, both)).toEqual({
      x: 0.6,
      yLeft: 0.5,
      yRight: 0.5,
    });
  });

  it("stops a line at the end of its range", () => {
    expect(placeLine(DEFAULT_ZONE_SPLIT, "x", 0.95, W, both).x).toBe(0.88);
  });

  it("returns the same object when nothing changes", () => {
    expect(placeLine(DEFAULT_ZONE_SPLIT, "x", 0.5, W, both)).toBe(DEFAULT_ZONE_SPLIT);
    expect(placeLine(DEFAULT_ZONE_SPLIT, "x", 1.5, W, both)).toBe(DEFAULT_ZONE_SPLIT);
    expect(placeLine(DEFAULT_ZONE_SPLIT, "x", NaN, W, both)).toBe(DEFAULT_ZONE_SPLIT);
    const tight = both.map((h) => ({
      ...h,
      limits: normalizeLimits({ minSize: { width: 700, height: 80 } }),
    }));
    expect(placeLine(DEFAULT_ZONE_SPLIT, "x", 0.6, W, tight)).toBe(DEFAULT_ZONE_SPLIT);
  });

  it("places a horizontal line without holders", () => {
    expect(placeLine(DEFAULT_ZONE_SPLIT, "yLeft", 0.7, W, []).yLeft).toBe(0.7);
  });
});

describe("linkedLines", () => {
  const table: [SnapZone, Partial<Record<ResizeDirection, string[]>>][] = [
    ["left", { right: ["x"] }],
    ["right", { left: ["x"] }],
    ["top-left", { right: ["x"], bottom: ["yLeft"], "bottom-right": ["x", "yLeft"] }],
    ["bottom-left", { right: ["x"], top: ["yLeft"], "top-right": ["x", "yLeft"] }],
    ["top-right", { left: ["x"], bottom: ["yRight"], "bottom-left": ["x", "yRight"] }],
    ["bottom-right", { left: ["x"], top: ["yRight"], "top-left": ["x", "yRight"] }],
  ];
  const directions: ResizeDirection[] = [
    "top",
    "right",
    "bottom",
    "left",
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
  ];

  for (const [zone, linked] of table) {
    it.each(directions)(`${zone} resized at %s`, (direction) => {
      expect(linkedLines(zone, direction)).toEqual(linked[direction] ?? null);
    });
  }
});

describe("dragLines", () => {
  const W: Size = { width: 1000, height: 600 };
  const both: ZoneHolder[] = (["left", "right"] as const).map((zone) => ({
    id: zone,
    zone,
    limits: normalizeLimits(),
  }));
  const drag = (delta: Point) => dragLines(DEFAULT_ZONE_SPLIT, ["x"], delta, W, both, 12);

  it("moves the line by the pointer's distance", () => {
    expect(drag({ x: 100, y: 0 }).x).toBe(0.6);
    expect(drag({ x: -13, y: 0 }).x).toBe(0.487);
  });

  it("sticks to the middle within the threshold, exactly", () => {
    expect(drag({ x: 5, y: 0 }).x).toBe(0.5);
    expect(drag({ x: -12, y: 0 }).x).toBe(0.5);
  });
});

describe("resizeLines", () => {
  const W: Size = { width: 1000, height: 600 };
  const holder = (zone: SnapZone): ZoneHolder => ({ id: zone, zone, limits: normalizeLimits() });
  const both = [holder("left"), holder("right")];

  it("moves the vertical line by the width, towards the window's own side", () => {
    expect(resizeLines(DEFAULT_ZONE_SPLIT, "left", { width: 40, height: 0 }, W, both)?.x).toBe(
      0.54,
    );
    const moved = { ...DEFAULT_ZONE_SPLIT, x: 0.54 };
    expect(resizeLines(moved, "right", { width: 40, height: 0 }, W, both)?.x).toBe(0.5);
  });

  it("is null for a height on a half", () => {
    expect(resizeLines(DEFAULT_ZONE_SPLIT, "left", { width: 0, height: -40 }, W, both)).toBeNull();
  });

  it("moves the side's line by the height of a quarter, up for a bottom one", () => {
    expect(
      resizeLines(DEFAULT_ZONE_SPLIT, "bottom-right", { width: 20, height: 20 }, W, [
        holder("bottom-right"),
      ]),
    ).toEqual({ x: 0.48, yLeft: 0.5, yRight: 280 / 600 });
    expect(
      resizeLines(DEFAULT_ZONE_SPLIT, "top-left", { width: 0, height: 30 }, W, [holder("top-left")])
        ?.yLeft,
    ).toBe(330 / 600);
  });

  it("returns the split itself for a zero delta", () => {
    expect(resizeLines(DEFAULT_ZONE_SPLIT, "left", { width: 0, height: 0 }, W, both)).toBe(
      DEFAULT_ZONE_SPLIT,
    );
  });
});

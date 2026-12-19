import { describe, expect, it } from "vitest";
import { parseLayoutEntry } from "../../src/core/layout";

const valid = () => ({
  open: true,
  rect: { x: 10, y: 20, width: 300, height: 200 },
  stage: "normal",
  zone: null,
  restoreRect: null,
  prevStage: null,
});

describe("parseLayoutEntry", () => {
  const rejected: [string, unknown][] = [
    ["null", null],
    ["a string", "entry"],
    ["an empty object", {}],
    ["a missing rect", { ...valid(), rect: undefined }],
    ["a rect with NaN", { ...valid(), rect: { ...valid().rect, x: NaN } }],
    ["a rect with undefined", { ...valid(), rect: { ...valid().rect, x: undefined } }],
    ["a negative width", { ...valid(), rect: { ...valid().rect, width: -1 } }],
    ["an infinite width", { ...valid(), rect: { ...valid().rect, width: Infinity } }],
    ["an unknown stage", { ...valid(), stage: "floating" }],
    ["an unknown zone", { ...valid(), zone: "middle" }],
    ["a non-boolean open", { ...valid(), open: "yes" }],
    ["a snapped stage without a zone", { ...valid(), stage: "snapped", zone: null }],
    [
      "a snapped prevStage without a zone",
      { ...valid(), stage: "minimized", prevStage: "snapped", zone: null },
    ],
    ["a minimized prevStage", { ...valid(), prevStage: "minimized" }],
    [
      "a restoreRect with a non-finite field",
      { ...valid(), restoreRect: { x: 0, y: 0, width: 10, height: NaN } },
    ],
  ];

  it.each(rejected)("returns null for %s", (_name, value) => {
    expect(parseLayoutEntry(value)).toBeNull();
  });

  it("returns an independent copy without unknown keys", () => {
    const input = {
      ...valid(),
      stage: "snapped",
      zone: "left",
      restoreRect: { x: 1, y: 2, width: 3, height: 4 },
      prevStage: "normal",
      extra: "dropped",
    };
    const entry = parseLayoutEntry(input);
    expect(entry).toEqual({
      open: true,
      rect: input.rect,
      stage: "snapped",
      zone: "left",
      restoreRect: input.restoreRect,
      prevStage: "normal",
    });
    expect(entry).not.toBe(input);
    expect(entry?.rect).not.toBe(input.rect);
    expect(entry?.restoreRect).not.toBe(input.restoreRect);
  });
});

import { describe, expect, it } from "vitest";
import { resolveLength, resolvePosition } from "../../src/core/geometry/resolve";
import type { Length, PositionValue } from "../../src/core/types";

describe("resolveLength", () => {
  const cases: [string, Length, number, number][] = [
    ["a pixel count", 120, 800, 120],
    ["a percentage of the total", "25%", 800, 200],
    ["garbage that does not parse", "abc%" as Length, 800, 0],
  ];

  it.each(cases)("resolves %s", (_name, value, total, expected) => {
    expect(resolveLength(value, total)).toBe(expected);
  });
});

describe("resolvePosition", () => {
  const cases: [string, PositionValue, number][] = [
    ["center", "center", 250],
    ["a percentage", "50%", 400],
    ["a pixel count", 40, 40],
  ];

  it.each(cases)("resolves %s", (_name, value, expected) => {
    expect(resolvePosition(value, 800, 300)).toBe(expected);
  });
});

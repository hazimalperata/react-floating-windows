import type { Length, PositionValue } from "../types";

/** Turns a pixel count or a percentage into pixels. Anything unparsable is 0, never NaN. */
export function resolveLength(value: Length, total: number): number {
  const pixels = typeof value === "number" ? value : (parseFloat(value) / 100) * total;
  return Number.isFinite(pixels) ? pixels : 0;
}

export function resolvePosition(value: PositionValue, total: number, size: number): number {
  return value === "center" ? (total - size) / 2 : resolveLength(value, total);
}

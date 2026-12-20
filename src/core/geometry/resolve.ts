import type { Length, PositionValue } from "../types";

/**
 * The number in a percentage such as `"25%"`, or `null`. Strict on purpose: `"300"` without a
 * sign, `"12px%"` and `"%"` are not percentages, and `parseFloat` would read the first two.
 */
function parsePercent(value: string): number | null {
  if (!value.endsWith("%")) return null;
  const digits = value.slice(0, -1);
  if (digits.trim() !== digits || digits === "") return null;
  const number = Number(digits);
  return Number.isFinite(number) ? number : null;
}

/** Whether a value is a usable `Length`: a finite pixel count or a percentage. */
export function isLength(value: unknown): value is Length {
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && parsePercent(value) !== null;
}

/** Whether a value is a usable `PositionValue`. */
export const isPosition = (value: unknown): value is PositionValue =>
  value === "center" || isLength(value);

/**
 * Turns a pixel count or a percentage of `total` into pixels. A value that is not a usable
 * length resolves to 0, never to NaN.
 */
export function resolveLength(value: Length, total: number): number {
  const percent = typeof value === "string" ? parsePercent(value) : null;
  const pixels =
    typeof value === "number" ? value : percent === null ? NaN : (percent / 100) * total;
  return Number.isFinite(pixels) ? pixels : 0;
}

/** Like `resolveLength`, where `"center"` centers a window of `size` within `total`. */
export function resolvePosition(value: PositionValue, total: number, size: number): number {
  return value === "center" ? (total - size) / 2 : resolveLength(value, total);
}

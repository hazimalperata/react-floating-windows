import { useState } from "react";

/** Equality of plain data: primitives, arrays and plain objects (`Infinity` equals `Infinity`). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = Object.entries(a);
  if (left.length !== Object.keys(b).length) return false;
  return left.every(
    ([key, value]) =>
      Object.hasOwn(b, key) && deepEqual(value, (b as Record<string, unknown>)[key]),
  );
}

/**
 * Keeps the previous value while the new one is equal by content, so an inline object prop is
 * not a change on every render. The state update during render is the pattern React documents
 * for deriving state from a prop.
 */
export function useStableValue<T>(value: T): T {
  const [stable, setStable] = useState(value);
  if (deepEqual(stable, value)) return stable;
  setStable(value);
  return value;
}

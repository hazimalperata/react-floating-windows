import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DEFAULT_CASCADE_OFFSET,
  DEFAULT_GRAB_AREA,
  DEFAULT_SNAP,
  createWindowManager,
  type KeepInBounds,
  type Size,
  type SnapOptions,
  type WindowManager,
} from "../../core";
import { ManagerContext, type ManagerContextValue } from "../context";
import { DEFAULT_LABELS, type Labels } from "../labels";

export type WindowManagerRootProps = {
  /** A store created outside; the option props below are then ignored. */
  manager?: WindowManager;
  keepInBounds?: KeepInBounds;
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  /** Stored for the keyboard layer; `false` turns window cycling off. */
  cycleKey?: string | false;
  labels?: Partial<Labels>;
  children?: ReactNode;
};

/**
 * Development builds only. A bundler replaces `process.env.NODE_ENV` with a literal; a page
 * with no bundler has no `process`, the read throws, and that counts as production. A
 * `typeof process` guard would be wrong: bundlers leave it in, and in a browser it is
 * "undefined" even in development.
 */
export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

function shallowEqual(a: object | undefined, b: object | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  const left = Object.entries(a);
  if (left.length !== Object.keys(b).length) return false;
  return left.every(([key, value]) => Object.is(value, (b as Record<string, unknown>)[key]));
}

/**
 * Returns the previous value while the new one is equal by content, so an inline object prop
 * does not look like a change on every render.
 */
function useStableObject<T extends object>(value: T | undefined): T | undefined {
  const [stable, setStable] = useState(value);
  if (shallowEqual(stable, value)) return stable;
  setStable(value);
  return value;
}

const announceNothing = () => undefined;

export function WindowManagerRoot({
  manager,
  keepInBounds,
  grabArea: grabAreaProp,
  snap: snapProp,
  cascadeOffset,
  cycleKey = "F6",
  labels: labelsProp,
  children,
}: WindowManagerRootProps) {
  const grabArea = useStableObject(grabAreaProp);
  const snap = useStableObject(snapProp);
  const labelOverrides = useStableObject(labelsProp);

  // Creating a store is pure, so this is safe on the server. One is always made so that
  // `manager` can come and go without a conditional hook.
  const [owned] = useState(() =>
    createWindowManager({ keepInBounds, grabArea, snap, cascadeOffset }),
  );
  const store = manager ?? owned;
  const ownsStore = manager === undefined;

  useEffect(() => {
    if (!ownsStore) return;
    // Full values, so that dropping a prop puts the default back.
    owned.setOptions({
      keepInBounds: keepInBounds ?? "full",
      grabArea: grabArea ?? DEFAULT_GRAB_AREA,
      snap: { ...DEFAULT_SNAP, ...snap },
      cascadeOffset: cascadeOffset ?? DEFAULT_CASCADE_OFFSET,
    });
  }, [owned, ownsStore, keepInBounds, grabArea, snap, cascadeOffset]);

  const [surface, setSurfaceState] = useState<HTMLElement | null>(null);
  // Synchronous, unlike state: the second surface of a StrictMode double effect or of a
  // genuine mistake has to see the first one at once.
  const registered = useRef<HTMLElement | null>(null);
  const setSurface = useCallback((element: HTMLElement | null) => {
    if (element === null) {
      registered.current = null;
      setSurfaceState(null);
      return true;
    }
    if (registered.current !== null && registered.current !== element) {
      if (isDevelopment()) {
        throw new Error(
          "A <WindowManager.Root> can have only one surface (Boundary or Viewport), and a second one was rendered.",
        );
      }
      return false;
    }
    registered.current = element;
    setSurfaceState(element);
    return true;
  }, []);

  const [frames] = useState(() => new Map<string, HTMLElement>());
  const labels = useMemo(() => ({ ...DEFAULT_LABELS, ...labelOverrides }), [labelOverrides]);

  const value = useMemo<ManagerContextValue>(
    () => ({ store, labels, cycleKey, surface, setSurface, frames, announce: announceNothing }),
    [store, labels, cycleKey, surface, setSurface, frames],
  );

  return <ManagerContext.Provider value={value}>{children}</ManagerContext.Provider>;
}

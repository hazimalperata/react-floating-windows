import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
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
import { Announcer, useAnnouncer } from "./Announcer";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";

export type WindowManagerRootProps = {
  /** A store created outside; the option props below are then ignored. */
  manager?: WindowManager;
  keepInBounds?: KeepInBounds;
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  /** The key that moves focus to the next window (Shift reverses); `false` turns it off. */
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

/**
 * Function labels as stable wrappers that call the latest function the consumer passed, so an
 * inline `moved: (rect) => ...` changes neither the labels object nor the context. The latest
 * overrides are kept here and updated from an effect, and read only when a label is used,
 * never during render.
 */
function createLabelWrappers(initial: Partial<Labels> | undefined) {
  // Starts as the first render's labels, so a part that calls a label function while that
  // render is still happening already gets the consumer's text.
  let latest = initial;
  const wrappers: Pick<Labels, "snap" | "moved" | "resized"> = {
    snap: (zone) => (latest?.snap ?? DEFAULT_LABELS.snap)(zone),
    moved: (rect) => (latest?.moved ?? DEFAULT_LABELS.moved)(rect),
    resized: (rect) => (latest?.resized ?? DEFAULT_LABELS.resized)(rect),
  };
  return {
    wrappers,
    update(next: Partial<Labels> | undefined) {
      latest = next;
    },
  };
}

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

  // Creating a store is pure, so this is safe on the server. One is always made so that
  // `manager` can come and go without a conditional hook.
  const [owned] = useState(() =>
    createWindowManager({ keepInBounds, grabArea, snap, cascadeOffset }),
  );
  const store = manager ?? owned;
  const ownsStore = manager === undefined;

  // Full values, so that dropping a prop puts the default back.
  const options = useMemo(
    () => ({
      keepInBounds: keepInBounds ?? "full",
      grabArea: grabArea ?? DEFAULT_GRAB_AREA,
      snap: { ...DEFAULT_SNAP, ...snap },
      cascadeOffset: cascadeOffset ?? DEFAULT_CASCADE_OFFSET,
    }),
    [keepInBounds, grabArea, snap, cascadeOffset],
  );
  // What the owned store has now. It starts as what the store was created with, so a plain
  // mount calls nothing; it moves only while the store is ours.
  const applied = useRef(options);
  useEffect(() => {
    if (!ownsStore || applied.current === options) return;
    applied.current = options;
    owned.setOptions(options);
  }, [owned, ownsStore, options]);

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
  const [openerHints] = useState(() => new Map<string, HTMLElement>());
  const [presses] = useState(() => new Set<string>());
  const [labelWrappers] = useState(() => createLabelWrappers(labelsProp));
  const { wrappers } = labelWrappers;
  useIsomorphicLayoutEffect(() => {
    labelWrappers.update(labelsProp);
  });
  const close = labelsProp?.close ?? DEFAULT_LABELS.close;
  const minimize = labelsProp?.minimize ?? DEFAULT_LABELS.minimize;
  const maximize = labelsProp?.maximize ?? DEFAULT_LABELS.maximize;
  const restore = labelsProp?.restore ?? DEFAULT_LABELS.restore;
  const titleBarHelp = labelsProp?.titleBarHelp ?? DEFAULT_LABELS.titleBarHelp;
  const labels = useMemo<Labels>(
    () => ({ close, minimize, maximize, restore, titleBarHelp, ...wrappers }),
    [close, minimize, maximize, restore, titleBarHelp, wrappers],
  );

  const idPrefix = useId();
  const helpId = `${idPrefix}-help`;
  const { announce, regionRef } = useAnnouncer();
  const managerSnap = ownsStore ? snap : undefined;
  const value = useMemo<ManagerContextValue>(
    () => ({
      store,
      labels,
      cycleKey,
      surface,
      setSurface,
      frames,
      openerHints,
      presses,
      announce,
      helpId,
      snap: managerSnap,
      idPrefix,
    }),
    [
      store,
      labels,
      cycleKey,
      surface,
      setSurface,
      frames,
      openerHints,
      presses,
      announce,
      helpId,
      managerSnap,
      idPrefix,
    ],
  );

  return (
    <ManagerContext.Provider value={value}>
      {children}
      <Announcer regionRef={regionRef} helpId={helpId} help={titleBarHelp} />
    </ManagerContext.Provider>
  );
}

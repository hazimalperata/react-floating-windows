import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DEFAULT_CASCADE_OFFSET,
  DEFAULT_GRAB_AREA,
  DEFAULT_SNAP,
  createWindowManager,
  type KeepInBounds,
  type Layout,
  type Size,
  type SnapOptions,
  type WindowManagerStore,
} from "../../core";
import { ManagerContext, type ManagerContextValue } from "../context";
import { DEFAULT_LABELS, type Labels } from "../labels";
import { Announcer, useAnnouncer } from "./Announcer";
import { isDevelopment } from "../isDevelopment";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { createLayoutSync, type PersistOptions } from "./layoutSync";

export type WindowManagerRootProps = {
  /** A store created outside; the option props below are then ignored. */
  manager?: WindowManagerStore;
  keepInBounds?: KeepInBounds;
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  /** Where windows start, unless a saved layout (`persist`) or `layout` says otherwise. Read once, at mount. */
  defaultLayout?: Layout;
  /**
   * Places the windows whenever its content changes (a new object with the same content does
   * nothing). It wins over a saved layout at mount. It does not veto anything: a change the user
   * makes is not undone when the parent leaves `layout` as it was. To override a change, pass a
   * layout with different content.
   */
  layout?: Layout;
  /**
   * Reports every committed change of the layout, including the ones the user makes, never during
   * a gesture. A `layout` you passed in is not reported back, unless the manager had to adjust it
   * (a rectangle fitted into the surface, say): then the adjusted layout is.
   */
  onLayoutChange?: (layout: Layout) => void;
  /**
   * Saves the layout under `key` after each change and restores it at mount. `storage` is
   * `localStorage` by default; `version` (default 1) discards a layout saved under another one.
   * Storage that fails is ignored. Entries of windows that never mount again stay saved: call
   * `forget(id)` on the store (`useWindowManager()`) to drop one.
   */
  persist?: PersistOptions;
  /** The key that moves focus to the next window (Shift reverses); `false` turns it off. */
  cycleKey?: string | false;
  labels?: Partial<Labels>;
  children?: ReactNode;
};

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
  defaultLayout,
  layout,
  onLayoutChange,
  persist,
  cycleKey = "F6",
  labels: labelsProp,
  children,
}: WindowManagerRootProps) {
  const grabArea = useStableObject(grabAreaProp);
  const snap = useStableObject(snapProp);

  // Creating a store is pure, so this is safe on the server. One is always made so that
  // `manager` can come and go without a conditional hook.
  const [owned] = useState(() =>
    createWindowManager({
      keepInBounds,
      grabArea,
      snap,
      cascadeOffset,
      layout: layout ?? defaultLayout,
      layoutVersion: persist?.version,
    }),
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

  // Layout: controlled, saved and reported. See `layoutSync`; it runs in effects only.
  const [sync] = useState(createLayoutSync);
  const layoutText = useMemo(
    () => (layout === undefined ? undefined : JSON.stringify(layout)),
    [layout],
  );
  useIsomorphicLayoutEffect(() => {
    sync.update({ layout, layoutText, defaultLayout, onLayoutChange, persist });
  });
  // A layout effect, so that a saved layout is in place before the first paint. It runs after
  // the effects of the windows below it, which have registered by then; windows that register
  // later take their entry from the store.
  useIsomorphicLayoutEffect(() => sync.attach(store), [sync, store]);
  useIsomorphicLayoutEffect(() => {
    sync.applyProp();
  }, [sync, store, layoutText]);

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
      idPrefix,
      checkLayout: sync.check,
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
      idPrefix,
      sync,
    ],
  );

  return (
    <ManagerContext.Provider value={value}>
      {children}
      <Announcer regionRef={regionRef} helpId={helpId} help={titleBarHelp} />
    </ManagerContext.Provider>
  );
}

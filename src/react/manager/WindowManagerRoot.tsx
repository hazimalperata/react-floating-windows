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
import { ManagerContext, type ActivationCause, type ManagerContextValue } from "../context";
import { DEFAULT_LABELS, type Labels } from "../labels";
import { Announcer, useAnnouncer } from "./Announcer";
import { isDevelopment, warnOnce } from "../isDevelopment";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStableValue } from "../useStableValue";
import { createLayoutSync, type PersistOptions } from "./layoutSync";

export type WindowManagerRootProps = {
  /**
   * A store created outside (`createWindowManager`), for code outside the tree that moves
   * windows. It keeps its own options: `keepInBounds`, `grabArea`, `snap` and `cascadeOffset`
   * are then ignored (development warns). Default: the root creates one from those props.
   */
  manager?: WindowManagerStore;
  /**
   * `"full"` keeps every window inside the surface. `"titlebar"` lets a window leave it as long
   * as its grab area stays on the surface, so it can be dragged back. Default `"titlebar"`.
   */
  keepInBounds?: KeepInBounds;
  /**
   * The size of the part of a window's top edge that stays on the surface in `"titlebar"` mode.
   * Default 64 by 32.
   */
  grabArea?: Size;
  /**
   * Snapping for all windows; each key left out keeps its default. Default: off (no edges, no
   * grid, no other windows, no zones; threshold 12 px), except `linkedResize`, which is on:
   * resizing a snapped window at a line it shares with a neighbour moves that line.
   */
  snap?: Partial<SnapOptions>;
  /** The step, in pixels, of the cascade that places windows with no position. Default 32. */
  cascadeOffset?: number;
  /**
   * Where windows start, unless a saved layout (`persist`) or `layout` says otherwise. It is a
   * first-mount value: read when the store is first shown by a root, and not again when the root
   * mounts again with a store passed through `manager`, which keeps what it holds. A later change
   * of the prop does nothing (except when `persist.key` moves to an entry that holds nothing).
   */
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
   *
   * A new `key` while mounted (a workspace switch, a user who logs in) moves to that entry: the
   * old one is brought up to date first, then the new one is read and applied, or
   * `defaultLayout` when it holds nothing. A controlled `layout` still wins over what it holds.
   * A new `storage` object with the same `key` is used for the next write and not read, so an
   * inline object is harmless. Turning `persist` off keeps the arrangement on screen; the old
   * entry gets its last write.
   */
  persist?: PersistOptions;
  /**
   * The key that moves focus to the next window (Shift reverses), as `KeyboardEvent.key` names
   * it; `false` turns it off. Default `"F6"`.
   */
  cycleKey?: string | false;
  /**
   * Every text the library shows or announces, for translation: button names, the title bar's
   * help, and what is announced after a keyboard move, resize or stage change. Each key left out
   * keeps its English default.
   */
  labels?: Partial<Labels>;
  /** The surface (`WindowManager.Boundary` or `Viewport`), the windows, and anything else. */
  children?: ReactNode;
};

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
  const wrappers: Pick<Labels, "snap" | "moved" | "resized" | "snapped"> = {
    snap: (zone) => (latest?.snap ?? DEFAULT_LABELS.snap)(zone),
    moved: (rect) => (latest?.moved ?? DEFAULT_LABELS.moved)(rect),
    resized: (rect) => (latest?.resized ?? DEFAULT_LABELS.resized)(rect),
    snapped: (zone) => (latest?.snapped ?? DEFAULT_LABELS.snapped)(zone),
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
  // An inline object prop is not a change while its content is the same.
  const grabArea = useStableValue(grabAreaProp);
  const snap = useStableValue(snapProp);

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
      keepInBounds: keepInBounds ?? "titlebar",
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

  // A store passed in keeps its own options, so these props would do nothing without a word.
  useEffect(() => {
    if (manager === undefined) return;
    const ignored = Object.entries({ keepInBounds, grabArea, snap, cascadeOffset })
      .filter(([, value]) => value !== undefined)
      .map(([optionName]) => optionName);
    if (ignored.length === 0) return;
    warnOnce(
      sync,
      "options-with-manager",
      `${ignored.join(", ")} on <WindowManager.Root> ${ignored.length === 1 ? "is" : "are"} ignored: the store passed through manager keeps its own options. Give them to createWindowManager(), or call setOptions() on the store.`,
    );
  }, [manager, keepInBounds, grabArea, snap, cascadeOffset, sync]);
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
  const persistKey = persist?.key;
  const persistStorage = persist?.storage;
  // After `attach`, which reads the entry it starts with; before `applyProp`, so that a
  // controlled layout of the same commit is applied over whatever the new entry held.
  useIsomorphicLayoutEffect(() => {
    sync.retarget();
  }, [sync, store, persistKey, persistStorage]);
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
  const [activations] = useState(() => new Map<string, ActivationCause>());
  const [targets] = useState(() => new Map<string, HTMLElement[]>());
  // Set by the last layout effect of the first commit: those of the windows below run first.
  const mounted = useRef(false);
  useIsomorphicLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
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
  const maximized = labelsProp?.maximized ?? DEFAULT_LABELS.maximized;
  const restored = labelsProp?.restored ?? DEFAULT_LABELS.restored;
  const minimized = labelsProp?.minimized ?? DEFAULT_LABELS.minimized;
  const labels = useMemo<Labels>(
    () => ({
      close,
      minimize,
      maximize,
      restore,
      titleBarHelp,
      maximized,
      restored,
      minimized,
      ...wrappers,
    }),
    [close, minimize, maximize, restore, titleBarHelp, maximized, restored, minimized, wrappers],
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
      activations,
      targets,
      mounted,
      announce,
      helpId,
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
      activations,
      targets,
      announce,
      helpId,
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

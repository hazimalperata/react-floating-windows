import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  getWindow,
  type Length,
  type PositionValue,
  type Rect,
  type Size,
  type SnapOptions,
  type Stage,
} from "../../core";
import { useManagerContext, WindowContext, type WindowContextValue } from "../context";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStableValue } from "../useStableValue";
import { useWindowFocus } from "./useWindowFocus";

export type WindowRootProps = {
  /** Unique within one manager. */
  id: string;
  /** What `useWindows()` reports. */
  title?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultPosition?: { x: PositionValue; y: PositionValue };
  defaultSize?: { width: Length; height: Length };
  minSize?: Size;
  maxSize?: Size;
  aspectRatio?: number;
  alwaysOnTop?: boolean;
  snap?: Partial<SnapOptions> | false;
  draggable?: boolean;
  resizable?: boolean;
  closeOnEscape?: boolean;
  keepMounted?: boolean;
  /**
   * Drops what the manager remembers about this window (its place, stage and stacking, also in a
   * saved layout) when the component unmounts. Use it for ids that come from data, such as one
   * window per document, so that a saved layout does not grow with every id ever used. Default
   * `false`: the same id comes back where it was.
   */
  forgetOnUnmount?: boolean;
  /** Every change of the live rectangle, including each frame of a gesture. */
  onRectChange?: (rect: Rect) => void;
  /** Committed changes only. */
  onRectChangeEnd?: (rect: Rect) => void;
  onStageChange?: (stage: Stage) => void;
  children?: ReactNode;
};

/** What the store last reported for this window, to tell what changed. `null`: not registered. */
const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

type Seen = { open: boolean; stage: Stage; rect: Rect; placed: boolean };

/**
 * Registers a window with the manager and owns its open state. It renders no element of its
 * own: the frame renders into the manager's surface.
 */
export function WindowRoot({
  id,
  title,
  open,
  defaultOpen,
  onOpenChange,
  defaultPosition,
  defaultSize,
  minSize,
  maxSize,
  aspectRatio,
  alwaysOnTop,
  snap,
  draggable = true,
  resizable = true,
  closeOnEscape = false,
  keepMounted = false,
  forgetOnUnmount = false,
  onRectChange,
  onRectChangeEnd,
  onStageChange,
  children,
}: WindowRootProps) {
  const { store, checkLayout } = useManagerContext("Window.Root");

  // Limits, pin, title and snap: configured by value after registration, and given to
  // `register` as they are at that moment so the first rectangle already respects them.
  const settings = useStableValue({ title, minSize, maxSize, aspectRatio, alwaysOnTop, snap });

  // Callbacks, the controlled value and the registration config are read through this, so an
  // inline function never re-subscribes anything and a re-registration (new id or store) uses
  // the props of that moment. Updated before any other effect of the commit.
  const latest = useRef({
    open,
    onOpenChange,
    onRectChange,
    onRectChangeEnd,
    onStageChange,
    forgetOnUnmount,
    checkLayout,
    initialOpen: open ?? defaultOpen ?? false,
    position: defaultPosition,
    size: defaultSize,
    settings,
  });
  useIsomorphicLayoutEffect(() => {
    latest.current = {
      open,
      onOpenChange,
      onRectChange,
      onRectChangeEnd,
      onStageChange,
      forgetOnUnmount,
      checkLayout,
      initialOpen: open ?? defaultOpen ?? false,
      position: defaultPosition,
      size: defaultSize,
      settings,
    };
  });

  /** The settings the store has, so that nothing is configured when nothing differs. */
  const applied = useRef(settings);

  const seen = useRef<Seen | null>(null);

  // Set by the registration effect's cleanup, read by the same instance's next run. React's
  // StrictMode unmounts and mounts an effect again to check it; the core, by its rules, does not
  // give focus to a window that registers again from what it remembers, so a window that was
  // active would come back inactive in development only. A real unmount destroys this ref with
  // the instance, so a later remount never takes focus this way.
  const released = useRef<{ store: typeof store; id: string; active: boolean } | null>(null);

  useIsomorphicLayoutEffect(() => {
    // The store would overwrite silently or throw its own message; a window id is the one
    // thing two roots must not share, so say so in terms of the component.
    if (getWindow(store.getSnapshot(), id) !== undefined) {
      throw new Error(
        `Two <Window.Root> components use the id "${id}". Window ids must be unique within one manager.`,
      );
    }
    const current = latest.current;
    applied.current = current.settings;
    const unregister = store.register({
      id,
      open: current.initialOpen,
      position: current.position,
      size: current.size,
      ...current.settings,
    });
    const before = released.current;
    released.current = null;
    if (before?.active === true && before.store === store && before.id === id) {
      const win = getWindow(store.getSnapshot(), id);
      if (win?.open === true && win.stage !== "minimized") store.activate(id);
    }
    return () => {
      released.current = {
        store,
        id,
        active: store.getSnapshot().activeId === id,
      };
      unregister();
      seen.current = null;
      if (latest.current.forgetOnUnmount) {
        // After the commit, not now: StrictMode's second effect run and a window that mounts
        // again with the same id in the same commit register before this runs, and `forget`
        // leaves a registered id alone. Only a window that really went away is forgotten.
        const { checkLayout: check } = latest.current;
        queueMicrotask(() => {
          store.forget(id);
          // Forgetting notifies nobody, so the saved layout is brought up to date by hand.
          check();
        });
      }
    };
  }, [store, id]);

  // Later prop changes reach the store through `configure`, compared by value so an inline
  // object does not reconfigure on every render.
  useEffect(() => {
    if (applied.current === settings) return;
    applied.current = settings;
    // A key that is undefined would leave the setting as it is; null clears it, so that taking
    // a prop away takes its limit away.
    store.configure(id, {
      title: settings.title ?? null,
      minSize: settings.minSize ?? null,
      maxSize: settings.maxSize ?? null,
      aspectRatio: settings.aspectRatio ?? null,
      alwaysOnTop: settings.alwaysOnTop ?? null,
      snap: settings.snap ?? null,
    });
  }, [store, id, settings]);

  // The `open` prop goes to the store when the prop changes, and after (re-)registration,
  // when the store may have remembered a different value.
  useEffect(() => {
    const win = getWindow(store.getSnapshot(), id);
    if (open === undefined || win === undefined || win.open === open) return;
    if (open) store.open(id);
    else store.close(id);
  }, [store, id, open]);

  // Watches the store for what the parent wants to hear about. Subscribing here (not through
  // render state) keeps a rectangle change from re-rendering the window's content.
  useEffect(() => {
    const read = (): Seen | null => {
      const win = getWindow(store.getSnapshot(), id);
      return win === undefined
        ? null
        : { open: win.open, stage: win.stage, rect: win.rect, placed: win.placed };
    };
    seen.current = read();

    const unsubscribeState = store.subscribe(() => {
      const before = seen.current;
      const now = read();
      seen.current = now;
      // First sight (registration) is not a change; the initial placement is not one either.
      if (now === null || before === null) return;
      const callbacks = latest.current;

      if (before.stage !== now.stage) callbacks.onStageChange?.(now.stage);
      // By value: a refit that leaves the numbers as they were is not a change.
      if (before.placed && now.placed && !sameRect(before.rect, now.rect)) {
        callbacks.onRectChangeEnd?.(now.rect);
      }
      // Last, because putting the store back runs this listener again with the state as it is
      // after the revert; what is reported above belongs to the state before it.
      if (before.open !== now.open) {
        if (callbacks.open === undefined) {
          callbacks.onOpenChange?.(now.open);
        } else if (now.open !== callbacks.open) {
          // Controlled and changed by another route: tell the parent, then put the store back
          // so the prop and the store agree.
          callbacks.onOpenChange?.(now.open);
          if (callbacks.open) store.open(id);
          else store.close(id);
        }
      }
    });

    const unsubscribeRect = store.subscribeRect(id, (rect) => {
      // Runs before the state listeners of the same change, so `seen` still holds the
      // previous state: a window that was not placed yet is being placed for the first time.
      if (seen.current?.placed === true) latest.current.onRectChange?.(rect);
    });

    return () => {
      unsubscribeState();
      unsubscribeRect();
    };
  }, [store, id]);

  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  const { requestOpener } = useWindowFocus(id);

  const requestOpen = useCallback(
    (next: boolean) => {
      // Before anything changes, while the trigger that was pressed still has focus.
      if (next && getWindow(store.getSnapshot(), id)?.open !== true) requestOpener();
      const callbacks = latest.current;
      if (callbacks.open === undefined) {
        if (next) store.open(id);
        else store.close(id);
      } else if (next !== callbacks.open) {
        callbacks.onOpenChange?.(next);
      }
    },
    [store, id, requestOpener],
  );

  const value = useMemo<WindowContextValue>(
    () => ({
      id,
      draggable,
      resizable,
      closeOnEscape,
      keepMounted,
      titleId,
      setTitleId,
      requestOpen,
    }),
    [id, draggable, resizable, closeOnEscape, keepMounted, titleId, requestOpen],
  );

  return <WindowContext.Provider value={value}>{children}</WindowContext.Provider>;
}

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  getWindow,
  type Length,
  type PositionValue,
  type Rect,
  type Size,
  type SnapOptions,
  type Stage,
  type WindowManagerState,
  type WindowManagerStore,
} from "../../core";
import { useManagerContext, WindowContext, type WindowContextValue } from "../context";
import { LOG_PREFIX, isDevelopment } from "../isDevelopment";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStableValue } from "../useStableValue";
import { useStoreSelector } from "../useStoreSelector";
import { useWindowFocus, type FocusProps } from "./useWindowFocus";

export type WindowRootProps = {
  /**
   * The window's name in the manager: unique within one manager, and the key of its entry in a
   * saved layout, so a stable id comes back where it was.
   */
  id: string;
  /**
   * What `useWindows()` reports (a taskbar's text), and the frame's accessible name when it has
   * no `Window.Title`.
   */
  title?: string;
  /** Controlled open state; pair it with `onOpenChange`. Default: uncontrolled. */
  open?: boolean;
  /** Whether an uncontrolled window starts open. Default `false`. */
  defaultOpen?: boolean;
  /**
   * Called when the window asks to open or close (a trigger, the close button, Escape, code
   * through the store). A controlled window changes only when the parent passes the new `open`.
   */
  onOpenChange?: (open: boolean) => void;
  /**
   * Where the window starts, in pixels, a percentage of the surface, or `"center"`. Read at
   * registration. Default: cascaded from the top-left.
   */
  defaultPosition?: { x: PositionValue; y: PositionValue };
  /** The starting size, in pixels or a percentage of the surface. Default 480 by 320. */
  defaultSize?: { width: Length; height: Length };
  /** The smallest a resize makes it. Default 120 by 80. */
  minSize?: Size;
  /** The largest a resize makes it; may hold `Infinity`. Default: no maximum. */
  maxSize?: Size;
  /** Width divided by height, kept on every resize. Default: none. */
  aspectRatio?: number;
  /** Keeps the window above all windows without it. Default `false`. */
  alwaysOnTop?: boolean;
  /**
   * Laid over the manager's snapping for this window; `false` turns snapping off for it.
   * Default: the manager's.
   */
  snap?: Partial<SnapOptions> | false;
  /** Whether the title bar and drag handles move it. Default `true`. */
  draggable?: boolean;
  /** Whether the resize handles show and work. Default `true`. */
  resizable?: boolean;
  /** Whether Escape inside the window closes it. Default `false`. */
  closeOnEscape?: boolean;
  /**
   * Keeps a closed window's frame in the document, hidden, so its content keeps its state (a
   * form being filled in, a scroll position). Default `false`: a closed window's frame unmounts.
   */
  keepMounted?: boolean;
  /**
   * Drops what the manager remembers about this window (its place, stage and stacking, also in a
   * saved layout) when the component unmounts. Use it for ids that come from data, such as one
   * window per document, so that a saved layout does not grow with every id ever used. Default
   * `false`: the same id comes back where it was.
   */
  forgetOnUnmount?: boolean;
  /**
   * Where focus goes when the window becomes active by being opened (a trigger, code, or by
   * mounting open after the manager's first render), by an activation from code, or by the
   * cycle key. Default `true`: into the window (its frame). A ref or a function: that element,
   * or the frame when it gives nothing in the document.
   *
   * `false`: the library never moves focus into it by itself; a click, Tab and the cycle key
   * still reach it. Pass it for a window that opens while the user may be typing elsewhere:
   * one rendered from fetched data, a timer or a lazy boundary, or a notification.
   *
   * A pointer press inside a window leaves focus where the browser puts it. A drag or resize
   * that ends on the window moves focus to its frame, never to this element, and not at all
   * with `false`. A window that becomes active only because the active one closed or was
   * minimized takes focus only when that window held it or focus was on nothing. Read when
   * focus moves, so it never re-renders.
   */
  initialFocus?: boolean | RefObject<HTMLElement | null> | (() => HTMLElement | null);
  /**
   * Where focus goes when the window is closed or minimized while it holds focus. Default `true`:
   * when closed, back to the element that had focus when it opened (a trigger, say); when
   * minimized, to the window that becomes active, else to that element, else off the hidden
   * window. `false`: focus is not moved. A ref or a function: that element instead of the one
   * focus came from, when it is in the document (a trigger that unmounted, say); otherwise the
   * default. Read when focus moves, so it never re-renders.
   */
  finalFocus?: boolean | RefObject<HTMLElement | null> | (() => HTMLElement | null);
  /**
   * Every change of the live rectangle, including each frame of a gesture. It runs often: keep
   * it cheap, and do not set React state from it.
   */
  onRectChange?: (rect: Rect) => void;
  /** Each committed change of the rectangle: the end of a gesture, a key press, a call. */
  onRectChangeEnd?: (rect: Rect) => void;
  /** Each change of the stage: normal, minimized, maximized or snapped. */
  onStageChange?: (stage: Stage) => void;
  /** The `Window.Frame`, and parts outside it such as a `Window.Trigger`. */
  children?: ReactNode;
};

/** What the store last reported for this window, to tell what changed. `null`: not registered. */
const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

type Seen = { open: boolean; stage: Stage; rect: Rect; placed: boolean };

/** The ids of each store that a production build already reported as used twice. */
const reported = new WeakMap<WindowManagerStore, Set<string>>();

function duplicateMessage(id: string): string {
  return `Two <Window.Root> components use the id "${id}". Window ids must be unique within one manager.`;
}

/**
 * Registers a window with the manager and owns its open state. It renders no element of its
 * own: the frame renders into the manager's surface.
 *
 * A second root with an id already in use is a mistake: development throws. A production build
 * logs it once and renders the second root as nothing, registering nothing, until the first one
 * unmounts; then the second takes over.
 */
export function WindowRoot(props: WindowRootProps) {
  const { id } = props;
  const { store } = useManagerContext("Window.Root");
  const [blocked, setBlocked] = useState<{ store: WindowManagerStore; id: string } | null>(null);
  const blockedHere = blocked?.store === store && blocked.id === id;
  // Only a blocked root watches for the id to come free; for any other it never changes.
  const free = useStoreSelector(
    store,
    useCallback(
      (state: WindowManagerState) => blockedHere && getWindow(state, id) === undefined,
      [blockedHere, id],
    ),
  );
  if (blockedHere && free) setBlocked(null);
  const onDuplicate = useCallback(() => setBlocked({ store, id }), [store, id]);
  if (blockedHere && !free) return null;
  return <WindowRootBody {...props} onDuplicate={onDuplicate} />;
}

function WindowRootBody({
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
  initialFocus = true,
  finalFocus = true,
  onRectChange,
  onRectChangeEnd,
  onStageChange,
  children,
  onDuplicate,
}: WindowRootProps & { onDuplicate: () => void }) {
  const { store } = useManagerContext("Window.Root");
  /** Whether this root registered the id. A root that found it taken acts on nothing. */
  const owner = useRef(false);
  /** This root, for its frames: see `WindowContextValue.root`. */
  const [root] = useState(() => ({}));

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
      const message = duplicateMessage(id);
      if (isDevelopment()) throw new Error(message);
      // A production page keeps working: the window that has the id stays, this root waits.
      const ids = reported.get(store) ?? new Set<string>();
      reported.set(store, ids);
      if (!ids.has(id)) {
        ids.add(id);
        console.error(`${LOG_PREFIX} ${message}`);
      }
      onDuplicate();
      return;
    }
    owner.current = true;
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
      owner.current = false;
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
        queueMicrotask(() => store.forget(id));
      }
    };
  }, [store, id, onDuplicate]);

  // Later prop changes reach the store through `configure`, compared by value so an inline
  // object does not reconfigure on every render.
  useEffect(() => {
    if (!owner.current || applied.current === settings) return;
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
    if (!owner.current || open === undefined || win === undefined || win.open === open) return;
    if (open) store.open(id);
    else store.close(id);
  }, [store, id, open]);

  // Watches the store for what the parent wants to hear about. Subscribing here (not through
  // render state) keeps a rectangle change from re-rendering the window's content.
  useEffect(() => {
    // Another root's window, for the moment before this one renders nothing.
    if (!owner.current) return;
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
  // Read by the focus rules when they apply; a new value never re-renders or re-subscribes.
  const focusProps = useRef<FocusProps>({ initialFocus, finalFocus });
  useIsomorphicLayoutEffect(() => {
    focusProps.current = { initialFocus, finalFocus };
  });
  const { requestOpener, focusAfterGesture } = useWindowFocus(id, focusProps, owner);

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
      } else if (next) {
        // Already open by the parent's word: bringing it back from minimized and forward does
        // not change `open`, so it is not the parent's to decide.
        store.open(id);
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
      title,
      setTitleId,
      requestOpen,
      focusAfterGesture,
      root,
    }),
    [
      id,
      draggable,
      resizable,
      closeOnEscape,
      keepMounted,
      titleId,
      title,
      requestOpen,
      focusAfterGesture,
      root,
    ],
  );

  return <WindowContext.Provider value={value}>{children}</WindowContext.Provider>;
}

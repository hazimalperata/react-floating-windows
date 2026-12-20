import type {
  DropTarget,
  KeepInBounds,
  Length,
  Point,
  PositionValue,
  Rect,
  ResizeDirection,
  RestingStage,
  Size,
  SnapOptions,
  SnapZone,
  Stage,
  ZoneSplit,
} from "./types";

// Every rectangle, point and size in these types is in CSS pixels, in the coordinates of the
// surface the windows live on: (0, 0) is its top-left corner and `setBounds` gives its size.

/** What is remembered about one window, between mounts and between sessions. */
export type LayoutEntry = {
  open: boolean;
  /** The committed rectangle. A window that was never placed has none and is not saved. */
  rect: Rect;
  stage: Stage;
  /** The zone of a snapped window (also while it is minimized from there), otherwise `null`. */
  zone: SnapZone | null;
  /** Where a maximized or snapped window goes back to on restore, otherwise `null`. */
  restoreRect: Rect | null;
  /** The stage a minimized window returns to, otherwise `null`. */
  prevStage: RestingStage | null;
};

/** A saved arrangement of windows, as `getLayout` writes it and `setLayout` reads it. */
export type Layout = {
  /** Compared with the manager's `layoutVersion`; a layout of another version is ignored. */
  version: number;
  /** Entries by window id, also for windows that are not mounted at the moment of saving. */
  windows: Record<string, LayoutEntry>;
  /** Stacking order, back to front. Ids without an entry are dropped when it is read. */
  order: string[];
  /** The focused window, or `null` if it had no entry. Missing in older layouts: read as `null`. */
  activeId: string | null;
  /**
   * Where the lines between the snap zones run. Optional so that layouts written by hand and by
   * earlier builds still type-check; a layout without it puts the lines at the middle.
   */
  zoneSplit?: ZoneSplit;
};

/** What the function returned by `register` accepts. */
export type UnregisterOptions = {
  /**
   * Leave nothing behind: without it the store remembers the window's state and place in the
   * stack, so that the same id comes back where it was. Use it for ids that come from data.
   */
  forget?: boolean;
};

/**
 * A window as it registers. Only `id` is required. A value that is missing, `null` or of the
 * wrong kind counts as not set, and the default applies.
 */
export type WindowConfig = {
  /** Unique among the registered windows; a non-empty string. */
  id: string;
  title?: string | null;
  /** Whether the window starts open. Default `false`. */
  open?: boolean;
  /** Where the window starts. Omitted or invalid: the window is cascaded. */
  position?: { x: PositionValue; y: PositionValue };
  /** The starting size. Omitted or invalid, field by field: `DEFAULT_SIZE`. */
  size?: { width: Length; height: Length };
  /** Default `DEFAULT_MIN_SIZE`. */
  minSize?: Size | null;
  /** May hold `Infinity`. Default: no maximum. */
  maxSize?: Size | null;
  /** Width divided by height, kept on every resize. Default: none. */
  aspectRatio?: number | null;
  /** Keeps the window above all windows without it. Default `false`. */
  alwaysOnTop?: boolean | null;
  /** Laid over the manager's snapping for this window; `false` turns snapping off for it. */
  snap?: Partial<SnapOptions> | false | null;
};

/**
 * A change to a registered window. A key that is absent or `undefined` leaves its setting as it
 * is; `null` clears it back to not set (no minimum, no maximum, no ratio, no snapping of its own,
 * no title, not always on top); a value of the wrong kind is ignored and the previous one stays.
 */
export type WindowConfigPatch = Partial<
  Pick<WindowConfig, "title" | "minSize" | "maxSize" | "aspectRatio" | "alwaysOnTop" | "snap">
>;

/** One registered window, as the snapshot holds it. Never mutated: a change makes a new object. */
export type WindowState = {
  id: string;
  title: string | undefined;
  open: boolean;
  /**
   * False until the surface has been measured and the first rectangle resolved. Geometry and
   * stage actions ignore a window that is not placed; its `rect` is a zero rectangle meanwhile.
   */
  placed: boolean;
  /** The committed rectangle. During a gesture the one on screen comes from `getRect`. */
  rect: Rect;
  stage: Stage;
  /** The zone of a snapped window (also while it is minimized from there), otherwise `null`. */
  zone: SnapZone | null;
  /** Where a maximized or snapped window goes back to on restore, otherwise `null`. */
  restoreRect: Rect | null;
  /** The stage a minimized window returns to, otherwise `null`. */
  prevStage: RestingStage | null;
  alwaysOnTop: boolean;
};

/** The running drag or resize, as the snapshot shows it. */
export type GestureState = {
  id: string;
  kind: "move" | "resize";
  /** The dragged edge or corner of a resize; `null` for a move. */
  direction: ResizeDirection | null;
  /** Where a dragged window lands if it is released now; needs `snap.zones`. */
  dropTarget: DropTarget | null;
};

/** The store's state. Immutable: every change produces a new object and keeps what did not change. */
export type WindowManagerState = {
  /**
   * Registered windows by id. Read an id that comes from data with `getWindow`: a plain lookup
   * finds inherited properties, so `windows.constructor` is not `undefined`.
   */
  windows: Readonly<Record<string, WindowState>>;
  /** Registration order; `activateNext` and `activatePrevious` walk it. */
  ids: readonly string[];
  /** Stacking order, back to front. Always-on-top windows come after all others. */
  order: readonly string[];
  /** The focused window: open and not minimized, or `null` if there is none. */
  activeId: string | null;
  /** The size of the surface; 0 by 0 until it is measured. */
  bounds: Size;
  /** The running drag or resize, or `null`. */
  gesture: GestureState | null;
  /** Where the lines between the snap zones run; snapped windows fill their zones under them. */
  zoneSplit: ZoneSplit;
};

/** Options of `createWindowManager`. An invalid value falls back to its default. */
export type WindowManagerOptions = {
  /**
   * `"full"` keeps every window inside the surface. `"titlebar"` lets a window leave it as long
   * as its grab area stays on the surface, so it can be dragged back. Default `"titlebar"`.
   */
  keepInBounds?: KeepInBounds;
  /** The size of the part of a window's top edge that stays on the surface in `"titlebar"` mode. */
  grabArea?: Size;
  /** Snapping for all windows; each key left out keeps its default (see `DEFAULT_SNAP`). */
  snap?: Partial<SnapOptions>;
  /** The step of a cascade, in pixels. Default `DEFAULT_CASCADE_OFFSET`. */
  cascadeOffset?: number;
  /**
   * A saved layout. Each window that registers with an id it holds takes its entry; its
   * `activeId` takes focus when that window registers. Invalid entries are dropped one by one.
   */
  layout?: Layout;
  /** Default 1. A layout of another version is ignored. */
  layoutVersion?: number;
};

/** The manager's options as the store uses them: every value valid, nothing left out, never changed. */
export type ResolvedWindowManagerOptions = Readonly<{
  keepInBounds: KeepInBounds;
  grabArea: Readonly<Size>;
  snap: Readonly<SnapOptions>;
  cascadeOffset: number;
  layoutVersion: number;
}>;

/** Drives a gesture that `beginGesture` started. Once the gesture has ended, every call does nothing. */
export type GestureHandle = {
  /**
   * Moves the pointer. Only the live rectangle changes (see `getRect`); the snapshot changes
   * when a maximized or snapped window is torn off, when the drop target changes, and when the
   * gesture lands. A point that is not finite is ignored.
   */
  update(pointer: Point): void;
  /** Lands the window: on its drop target if there is one, otherwise where it is. */
  commit(): void;
  /** Puts the window back as it was when the gesture began. */
  cancel(): void;
};

/**
 * A window manager without a UI: it holds the windows' state and answers actions. Every action
 * on an unknown id does nothing. An action that changes nothing keeps the snapshot and notifies
 * nobody; one that changes something replaces the snapshot and notifies each listener once.
 */
export type WindowManagerStore = {
  /** The current state. The same object comes back until something changes. */
  getSnapshot(): WindowManagerState;
  /**
   * Calls `listener` after every change, once the new snapshot is in place; returns the
   * function that unsubscribes it. A listener may call actions. If a listener throws, the other
   * listeners are still called and the action returns normally; the first error is then thrown
   * asynchronously, so that it reaches the host's uncaught-error reporting.
   */
  subscribe(listener: () => void): () => void;
  /**
   * The rectangle a window is drawn at: during a gesture it follows the pointer while the
   * snapshot's `rect` stays the committed one. A window that is not placed yet reports a zero
   * rectangle; an id that is not registered gives `undefined`.
   */
  getRect(id: string): Rect | undefined;
  /**
   * Calls `listener` with the new live rectangle of window `id` whenever it changes, before the
   * state listeners are told; returns the function that unsubscribes it. It may be subscribed
   * before the window registers and survives an unregister. A listener that throws does not stop
   * the others or the action that moved the window; see `subscribe` for where the error goes.
   */
  subscribeRect(id: string, listener: (rect: Rect) => void): () => void;
  /**
   * Adds a window and returns the function that removes it. Throws a `TypeError` for a config
   * that is not an object or has no non-empty string id, and an `Error` for an id that is
   * already registered. Otherwise the window is always registered, and the returned function
   * always comes back, whatever a listener does. If the store remembers the id (from the `layout`
   * option, `setLayout` or an earlier unregister), the remembered state and place in the stack win
   * over the config, and the window does not ask for focus: it ends up active only if a layout
   * named it as the active window, or if no other window can hold focus. A window with no
   * remembered state that registers open becomes active. A ratio outside 1e-6 to 1e6 counts as
   * none. The returned function keeps what it knows about the window unless told to forget, or
   * unless the window never had a rectangle (it was never placed, nor did it come from an entry
   * with one); it does nothing when called again, or once the id has been registered anew.
   */
  register(config: WindowConfig): (options?: UnregisterOptions) => void;
  /**
   * Drops what the store remembers about an id that is not registered: its entry and its place
   * in the stack. The next registration starts from its config. Changes what `getLayout` returns,
   * not the snapshot: listeners are notified once if something was dropped, and the snapshot
   * stays the same object. Does nothing, and notifies nobody, for a registered id or one that
   * was not remembered.
   */
  forget(id: string): void;
  /**
   * Changes a registered window; see `WindowConfigPatch` for absent, `undefined` and `null`.
   * After a change of limits the window is moved back inside them; clearing a maximum does not
   * grow it and clearing a ratio leaves it as it is. A running gesture picks up the change.
   */
  configure(id: string, patch: WindowConfigPatch): void;
  /**
   * Changes manager options. A key left out or `undefined` keeps its value, an invalid one is
   * ignored, and `snap` is merged key by key. Every window is fitted again.
   */
  setOptions(patch: Omit<WindowManagerOptions, "layout" | "layoutVersion">): void;
  /**
   * The manager's options as the store uses them, after invalid values fell back to their
   * defaults; `layout` is not part of it. The object and its `snap` are frozen and stay the
   * same objects until `setOptions` changes a value, so they can be compared by identity.
   */
  getOptions(): ResolvedWindowManagerOptions;
  /**
   * The snapping a gesture on window `id` uses: the manager's options with the window's own
   * override on top. A window that turned snapping off (`snap: false`) gets every kind off and no
   * grid. An id that is not registered gets the manager's. The result is frozen; it is the same
   * object as `getOptions().snap` while the window has no override of its own.
   */
  getSnap(id: string): Readonly<SnapOptions>;
  /**
   * The size of the surface. Until it is measured (finite and greater than 0) windows wait
   * unplaced; afterwards they are fitted to every new size. Other sizes are ignored.
   */
  setBounds(bounds: Size): void;
  /** Opens a window, out of minimized if it was, and focuses it. */
  open(id: string): void;
  /** Closes a window and ends its gesture. Its stage is kept for the next `open`. */
  close(id: string): void;
  /**
   * Closes a window that is shown (open and not minimized). Opens any other: a closed one, and
   * an open, minimized one, which comes back out of minimized and is focused. See `open` and
   * `close`.
   */
  toggle(id: string): void;
  /** Raises a window within its band and focuses it. Ignored for a closed or minimized window. */
  activate(id: string): void;
  /** Minimizes a placed window and ends its gesture; focus goes to the topmost open window. */
  minimize(id: string): void;
  /** Fills the surface with a placed window that is not minimized, and ends its gesture. */
  maximize(id: string): void;
  /** Restores a maximized window, maximizes any other. */
  toggleMaximize(id: string): void;
  /**
   * Puts a placed window that is not minimized into a zone, and ends its gesture. An unknown
   * zone is ignored.
   */
  snap(id: string, zone: SnapZone): void;
  /**
   * Ends a window's gesture and brings it back: a minimized window to the stage it came from
   * (and focuses it), a maximized or snapped one to its rectangle from before, fitted to the
   * surface. A normal window is left as it is.
   */
  restore(id: string): void;
  /**
   * Moves a window. Like every geometry action it is ignored for a window that is not placed,
   * during the window's own gesture, and for input that is not finite; the result is kept
   * inside the window's limits and the surface, and a maximized or snapped window becomes normal.
   */
  moveTo(id: string, point: Point): void;
  /** Moves a window by `delta`; see `moveTo`. */
  moveBy(id: string, delta: Point): void;
  /** Resizes a window from its top-left corner; see `moveTo`. A negative size is ignored. */
  resizeTo(id: string, size: Size): void;
  /**
   * Resizes a window by `delta` from its top-left corner; see `moveTo`. A snapped window that is
   * open, with `linkedResize` on, moves the zone lines it touches instead (the width moves the
   * vertical line, the height the line of its side) and the snapped windows on both sides follow,
   * all as one change; it stays snapped. A height on a half has no line, so it frees the window.
   */
  resizeBy(id: string, delta: Size): void;
  /** Moves and resizes a window at once; see `moveTo`. A negative size is ignored. */
  setRect(id: string, rect: Rect): void;
  /**
   * Brings a window that sticks out of the surface back inside it, as `"full"` would place it.
   * It does nothing for a window that is already inside, is snapped, maximized or minimized,
   * is not placed or unknown, or is in its own gesture.
   */
  reveal(id: string): void;
  /**
   * Starts a drag or a resize and focuses the window; `pointer` is the start point. Returns
   * `null` for a window that is unknown, closed, minimized or not placed, while another gesture
   * runs, for a resize of a maximized window, and for a kind or pointer it does not understand.
   * A resize of a snapped window at an edge it shares with a neighbour (and `linkedResize` on)
   * moves the zone line: the neighbours' live rectangles follow, only the end of the gesture
   * changes the snapshot, and the window stays snapped. Any other resize frees it from its zone.
   * Closing, unregistering, stage actions, `tile`, `cascade` and `setLayout` end the gesture as
   * a cancel; the handle then does nothing.
   */
  beginGesture(
    id: string,
    kind: "move" | { resize: ResizeDirection },
    pointer: Point,
  ): GestureHandle | null;
  /** Staircases the open, placed windows that are not minimized, bottom first, at their own sizes. */
  cascade(): void;
  /**
   * Splits the surface into a grid for the open, placed windows that are not minimized, bottom
   * first, with `gap` pixels between cells. Each window keeps its limits and stays in its cell
   * unless its minimum size forbids it. A gap that is not a finite number of at least 0 counts as 0.
   */
  tile(gap?: number): void;
  /** Focuses and raises the next open window in registration order, wrapping around. */
  activateNext(): void;
  /** Focuses and raises the previous open window in registration order, wrapping around. */
  activatePrevious(): void;
  /**
   * A fresh copy of the arrangement, ready for JSON: every placed window, every window that is
   * remembered but not mounted (at its place in the stack), and the focused window. A window that
   * registered from an entry and waits for the first measurement is listed too, with that entry's
   * rectangle. While no registered window is active, `activeId` is the one a layout is still
   * waiting to give focus to, so that applying the result keeps it.
   */
  getLayout(): Layout;
  /**
   * Applies a saved layout: entries of registered windows now, the others when they register.
   * The layout's active window gets focus if it can hold it; otherwise focus stays where it is,
   * or goes to the topmost open window. A layout that does not parse is ignored as a whole.
   * Applying the layout `getLayout` just returned changes nothing, notifies nobody and leaves a
   * running gesture alone; a layout that changes something ends the gesture. An entry of a
   * maximized or snapped window without a `restoreRect` gets its own rectangle as one.
   */
  setLayout(layout: Layout): void;
  /**
   * Moves the lines between the snap zones, and every snapped window with them, also the closed
   * and minimized ones, which come back in their zone under the new lines. Each key of `patch` is
   * a fraction of the surface strictly between 0 and 1; one that is not is ignored, and one that
   * would squeeze a snapped window past its limits stops at them; a side with no window holds the
   * line at the default minimum size. Does nothing while the surface is not measured. Ends a
   * running gesture when it changes something.
   */
  setZoneSplit(patch: Partial<ZoneSplit>): void;
};

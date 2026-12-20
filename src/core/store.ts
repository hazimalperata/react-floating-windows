import { clampRect, normalizeLimits } from "./geometry/clamp";
import { createEmitter } from "./emitter";
import { createGestures, effectiveSnap, otherRects } from "./gesture";
import {
  buildLayout,
  entryFromWindow,
  entryPatch,
  initialWindow,
  parseLayout,
  placedEntryPatch,
  placedOrder,
  rankOf,
  readLayout,
  savedOrder,
  usableRect,
} from "./layout";
import type {
  WindowManagerOptions,
  WindowManagerState,
  WindowManagerStore,
  WindowState,
} from "./manager-types";
import {
  activateWindow,
  applyOrder,
  cascadeAll,
  chooseActive,
  cycle,
  type Fit,
  fitRect,
  getWindow,
  maximizePatch,
  minimizePatch,
  patchWindow,
  placeByLayout,
  raise,
  removeWindow,
  restorePatch,
  settleActive,
  snapPatch,
  tileAll,
} from "./transitions";
import {
  initialRect,
  makeMeta,
  type Meta,
  measured,
  nextLimits,
  nextPinned,
  nextSnap,
  nextTitle,
  readConfig,
  sameLimits,
} from "./meta";
import type { LayoutEntry } from "./layout";
import type { Rect } from "./types";
import {
  DEFAULT_SETTINGS,
  finite,
  isObject,
  isSoundRect,
  isZone,
  readLayoutVersion,
  readSettings,
} from "./validate";

/**
 * What a running gesture must re-read after an action: `env` for what it snaps to, `stale`
 * when the bounds or the limits changed as well, so that the window is fitted when it lands.
 */
type Refresh = "env" | "stale" | null;

/**
 * Creates a store that holds the windows of one surface. Options that are invalid fall back to
 * their defaults one by one; see `WindowManagerStore` for what the store does.
 */
export function createWindowManager(options: WindowManagerOptions = {}): WindowManagerStore {
  let state: WindowManagerState = {
    windows: {},
    ids: [],
    order: [],
    activeId: null,
    bounds: { width: 0, height: 0 },
    gesture: null,
  };
  const given: WindowManagerOptions = isObject(options) ? options : {};
  let settings = readSettings(given, DEFAULT_SETTINGS);
  let cascaded = 0;

  const emitter = createEmitter();
  const metas = new Map<string, Meta>();
  /** Last known state of windows that are not registered right now, by id. */
  const pending = new Map<string, LayoutEntry>();
  const layoutVersion = readLayoutVersion(given.layoutVersion);
  const initial = readLayout(given.layout, layoutVersion);
  for (const [id, entry] of initial.entries) pending.set(id, entry);
  /**
   * Remembered stacking positions, by id: those of a layout, and those of windows when they
   * unregistered. A window that registers from an entry finds its place again by them.
   */
  let rank = rankOf(initial.order);
  /** The active window of the last layout applied, until that window registers. */
  let wantsFocus = initial.activeId;

  /** True when `state` was replaced without telling anyone yet (a gesture cancelled on the way). */
  let unpublished = false;

  /** Drops everything remembered about an id that is not registered; the snapshot never held it. */
  function forgetId(id: string): void {
    pending.delete(id);
    rank.delete(id);
    if (wantsFocus === id) wantsFocus = null;
  }

  /**
   * Whether every window `next` changed still has rectangles that can be drawn and saved. Inputs
   * are checked on the way in, but arithmetic can still overflow (a width of 1e308 grown by
   * 1e308), and one NaN would otherwise stay in the snapshot and make every saved layout invalid.
   */
  function sound(next: WindowManagerState): boolean {
    if (next.windows === state.windows) return true;
    return next.ids.every((id) => {
      const win = getWindow(next, id);
      if (win === undefined || win === getWindow(state, id)) return true;
      return isSoundRect(win.rect) && (win.restoreRect === null || isSoundRect(win.restoreRect));
    });
  }

  function publish(proposed: WindowManagerState, refresh: Refresh): void {
    // An action whose result could not be drawn is dropped as a whole.
    const next = sound(proposed) ? proposed : state;
    const quiet = next === state && !unpublished;
    const changed = next.windows !== state.windows;
    state = next;
    unpublished = false;
    // Snapping must not line up with a window that closed, minimized or left meanwhile, and a
    // running gesture works with the bounds and limits that hold now.
    if (refresh !== null || changed) gestures.refresh(refresh === "stale");
    if (quiet) return;
    const moved: [string, Rect][] = [];
    for (const id of next.ids) {
      // A window under a gesture is drawn from its live rectangle; the snapshot catches up when it lands.
      if (id === next.gesture?.id) continue;
      const rect = getWindow(next, id)?.rect;
      if (rect !== undefined && emitter.setLive(id, rect)) moved.push([id, rect]);
    }
    // Rectangle listeners first: they write to the DOM, and subscribers of the state
    // may read the result. A listener that calls an action runs it to completion, with its
    // own notifications, before the remaining listeners of this round are called; those are
    // then skipped where they would only get an older value than the one they already have.
    for (const [id, rect] of moved) emitter.notifyRect(id, rect);
    emitter.notifyState();
  }

  /** Every action ends here, also one that changed nothing: errors of listeners surface here. */
  function commit(proposed: WindowManagerState, refresh: Refresh = null): void {
    emitter.deliver(() => publish(proposed, refresh));
  }

  const fitFor = (s: WindowManagerState, id: string): Fit => ({
    bounds: s.bounds,
    mode: settings.keepInBounds,
    grab: settings.grabArea,
    limits: normalizeLimits({
      minSize: metas.get(id)?.minSize,
      maxSize: metas.get(id)?.maxSize,
      aspectRatio: metas.get(id)?.aspectRatio,
    }),
  });

  const gestures = createGestures({
    state: () => state,
    commit,
    setLive(id, rect) {
      if (emitter.setLive(id, rect)) emitter.notifyRect(id, rect);
    },
    fit: (id) => fitFor(state, id),
    env: (id) => ({
      ...fitFor(state, id),
      snap: effectiveSnap(settings.snap, metas.get(id)?.snap),
      others: otherRects(state, id),
    }),
  });

  /**
   * Ends a running gesture (that of `id`, or any) as a cancel without telling anyone yet: the
   * caller's own change follows, and the two reach subscribers as one notification.
   */
  function quietCancel(id?: string): void {
    const next = gestures.cancel(state, id);
    if (next === state) return;
    state = next;
    unpublished = true;
  }

  /** Stage changes and closing take a window out of its own gesture first. */
  function cancelThen(id: string, run: () => void): void {
    quietCancel(id);
    run();
    commit(state);
  }

  /** Places windows that are waiting for bounds and re-fits the others. */
  function refit(s: WindowManagerState): WindowManagerState {
    if (!measured(s.bounds)) return s;
    let next = s;
    for (const id of s.ids) {
      const win = getWindow(next, id);
      const meta = metas.get(id);
      if (win === undefined || meta === undefined || gestures.running(id)) continue;
      if (win.placed) {
        next = patchWindow(next, id, { rect: fitRect(win, fitFor(next, id)) });
      } else {
        const rect = initialRect(
          win,
          meta,
          fitFor(next, id),
          () => cascaded++,
          settings.cascadeOffset,
        );
        next = patchWindow(next, id, { placed: true, rect });
        meta.entryRect = null;
      }
    }
    return next;
  }

  /** Runs `recipe` for a registered window; unknown ids do nothing. */
  function update(id: string, recipe: (win: WindowState) => WindowManagerState): void {
    const win = getWindow(state, id);
    if (win !== undefined) commit(recipe(win));
  }

  /** Geometry and stage actions mean nothing before the first placement. */
  function updatePlaced(id: string, recipe: (win: WindowState) => WindowManagerState): void {
    update(id, (win) => (win.placed ? recipe(win) : state));
  }

  /** Direct geometry changes would fight the pointer, so they wait until the gesture is over. */
  function updateFree(id: string, recipe: (win: WindowState) => WindowManagerState): void {
    if (!gestures.running(id)) updatePlaced(id, recipe);
  }

  const withPatch = (id: string, patch: Partial<WindowState> | null) =>
    patch === null ? state : patchWindow(state, id, patch);

  /** What leaving the minimized stage changes; an unplaced window has no rectangle to fit yet. */
  function unminimize(win: WindowState): Partial<WindowState> | null {
    if (win.stage !== "minimized") return null;
    if (!win.placed) return { stage: win.prevStage ?? "normal", prevStage: null };
    return restorePatch(win, fitFor(state, win.id));
  }

  function applyRect(win: WindowState, rect: Rect): WindowManagerState {
    const fit = fitFor(state, win.id);
    const clamped = clampRect(rect, fit.bounds, fit.mode, fit.limits, fit.grab);
    // Taking a window out of a maximized or snapped stage is what makes it "free" again.
    const leaves = win.stage === "maximized" || win.stage === "snapped";
    return patchWindow(
      state,
      win.id,
      leaves
        ? { stage: "normal", zone: null, restoreRect: null, rect: clamped }
        : { rect: clamped },
    );
  }

  const manager: WindowManagerStore = {
    getSnapshot: () => state,

    subscribe: (listener) => emitter.subscribe(listener),

    getRect: emitter.live,

    subscribeRect: (id, listener) => emitter.subscribeRect(id, listener),

    register(given) {
      const config = readConfig(given);
      const { id } = config;
      if (getWindow(state, id) !== undefined) {
        throw new Error(`A window with the id "${id}" is already registered.`);
      }
      const entry = pending.get(id);
      const focus = wantsFocus === id;
      pending.delete(id);
      if (focus) wantsFocus = null;
      // An entry saved before the window was ever placed carries no usable rectangle.
      const meta = makeMeta(config, usableRect(entry));
      metas.set(id, meta);
      const win = initialWindow(config, entry);
      const added: WindowManagerState = {
        ...state,
        windows: { ...state.windows, [id]: win },
        ids: [...state.ids, id],
        order: [...state.order, id],
      };
      if (entry === undefined) {
        // A window that registers open takes focus, as it would if it were opened.
        commit(activateWindow(refit(raise(added, id)), id));
      } else {
        // One that comes back from an entry keeps the place it had and does not take focus,
        // unless a layout named it as the active window.
        const placed = refit(placeByLayout(added, id, rank));
        commit(focus ? chooseActive(placed, id) : settleActive(placed));
      }
      if (getWindow(state, id) === undefined) {
        // The window could not be placed (its rectangle overflowed): nothing was registered.
        metas.delete(id);
        if (entry !== undefined) pending.set(id, entry);
        if (focus) wantsFocus = id;
      }

      return (options) => {
        // After a second registration of the same id this function belongs to a window that is gone.
        if (metas.get(id) !== meta) return;
        quietCancel(id);
        const current = getWindow(state, id);
        if (current === undefined) return;
        if (isObject(options) && options.forget === true) {
          forgetId(id);
        } else {
          // Its place among the others is worked out while it is still in the stack.
          rank = rankOf(savedOrder(placedOrder(state), rank, [...pending.keys(), id]));
          pending.set(id, entryFromWindow(current, meta.entryRect));
        }
        metas.delete(id);
        emitter.dropLive(id);
        commit(settleActive(removeWindow(state, id)));
      };
    },

    forget(id) {
      if (getWindow(state, id) === undefined) forgetId(id);
    },

    configure(id, patch) {
      const meta = metas.get(id);
      const win = getWindow(state, id);
      if (meta === undefined || win === undefined || !isObject(patch)) return;
      const snap = nextSnap(patch.snap, meta.snap);
      const limits = nextLimits(patch, meta);
      const refitted = !sameLimits(limits, meta);
      Object.assign(meta, limits, { snap });
      let next = patchWindow(state, id, { title: nextTitle(patch.title, win.title) });
      // Clearing a maximum does not grow the window and clearing a ratio leaves it as it is:
      // the fit only ever moves a rectangle back inside its limits.
      if (refitted && win.placed) {
        next = patchWindow(next, id, { rect: fitRect(win, fitFor(next, id)) });
      }
      const pinned = nextPinned(patch.alwaysOnTop, win.alwaysOnTop);
      // Only a change of band reorders; setting the same value again must not raise the window.
      if (pinned !== win.alwaysOnTop) {
        next = raise(patchWindow(next, id, { alwaysOnTop: pinned }), id);
      }
      commit(next, refitted ? "stale" : "env");
    },

    setOptions(patch) {
      settings = readSettings(patch, settings);
      commit(refit(state), "stale");
    },

    setBounds(bounds) {
      if (!isObject(bounds) || !measured(bounds)) return;
      const same = bounds.width === state.bounds.width && bounds.height === state.bounds.height;
      commit(
        refit(same ? state : { ...state, bounds: { width: bounds.width, height: bounds.height } }),
        same ? null : "stale",
      );
    },

    open: (id) =>
      update(id, (win) => {
        const opened = patchWindow(state, id, { open: true, ...unminimize(win) });
        return activateWindow(opened, id);
      }),

    close: (id) =>
      cancelThen(id, () => update(id, () => settleActive(patchWindow(state, id, { open: false })))),

    toggle(id) {
      if (getWindow(state, id)?.open === true) manager.close(id);
      else manager.open(id);
    },

    activate: (id) => update(id, () => activateWindow(state, id)),

    minimize: (id) =>
      cancelThen(id, () =>
        updatePlaced(id, (win) => settleActive(withPatch(id, minimizePatch(win)))),
      ),

    maximize: (id) =>
      cancelThen(id, () =>
        updatePlaced(id, (win) => withPatch(id, maximizePatch(win, state.bounds))),
      ),

    toggleMaximize: (id) =>
      cancelThen(id, () => {
        if (getWindow(state, id)?.stage === "maximized") manager.restore(id);
        else manager.maximize(id);
      }),

    snap(id, zone) {
      // An unknown zone would be stored and make every later layout fail to parse.
      if (!isZone(zone)) return;
      cancelThen(id, () =>
        updatePlaced(id, (win) =>
          win.stage === "minimized" ? state : withPatch(id, snapPatch(win, zone, state.bounds)),
        ),
      );
    },

    restore: (id) =>
      cancelThen(id, () =>
        updatePlaced(id, (win) => {
          const restored = withPatch(id, restorePatch(win, fitFor(state, id)));
          return win.stage === "minimized" ? activateWindow(restored, id) : restored;
        }),
      ),

    moveTo: (id, point) =>
      updateFree(id, (win) =>
        isObject(point) && finite(point.x, point.y)
          ? applyRect(win, { ...win.rect, x: point.x, y: point.y })
          : state,
      ),

    moveBy: (id, delta) =>
      updateFree(id, (win) =>
        isObject(delta) && finite(delta.x, delta.y)
          ? applyRect(win, { ...win.rect, x: win.rect.x + delta.x, y: win.rect.y + delta.y })
          : state,
      ),

    resizeTo: (id, size) =>
      updateFree(id, (win) =>
        isObject(size) && isSoundRect({ x: 0, y: 0, width: size.width, height: size.height })
          ? applyRect(win, { ...win.rect, width: size.width, height: size.height })
          : state,
      ),

    resizeBy: (id, delta) =>
      updateFree(id, (win) =>
        isObject(delta) && finite(delta.width, delta.height)
          ? applyRect(win, {
              ...win.rect,
              width: win.rect.width + delta.width,
              height: win.rect.height + delta.height,
            })
          : state,
      ),

    setRect: (id, rect) =>
      updateFree(id, (win) =>
        isObject(rect) && isSoundRect(rect)
          ? applyRect(win, { x: rect.x, y: rect.y, width: rect.width, height: rect.height })
          : state,
      ),

    beginGesture: gestures.begin,

    tile(gap = 0) {
      quietCancel();
      const spacing = typeof gap === "number" && Number.isFinite(gap) && gap >= 0 ? gap : 0;
      commit(measured(state.bounds) ? tileAll(state, spacing, (id) => fitFor(state, id)) : state);
    },

    cascade() {
      quietCancel();
      commit(
        measured(state.bounds)
          ? cascadeAll(state, (id) => fitFor(state, id), settings.cascadeOffset)
          : state,
      );
    },

    activateNext: () => commit(cycle(state, 1)),

    activatePrevious: () => commit(cycle(state, -1)),

    getLayout: () =>
      buildLayout(state, pending, layoutVersion, (id) => metas.get(id)?.entryRect ?? null, rank),

    setLayout(layout) {
      const parsed = parseLayout(layout, layoutVersion);
      if (parsed === null) return;
      quietCancel();
      rank = rankOf(parsed.order);
      const { activeId } = parsed;
      // A window the layout names as active that is not registered yet takes focus when it is.
      wantsFocus = activeId !== null && getWindow(state, activeId) === undefined ? activeId : null;
      let next = state;
      for (const [id, entry] of Object.entries(parsed.windows)) {
        const win = getWindow(next, id);
        const meta = metas.get(id);
        if (win === undefined || meta === undefined) {
          pending.set(id, entry);
          continue;
        }
        if (win.placed) {
          next = patchWindow(next, id, placedEntryPatch(win, entry, fitFor(next, id)));
        } else {
          next = patchWindow(next, id, entryPatch(entry));
          meta.entryRect = usableRect(entry);
        }
      }
      commit(chooseActive(applyOrder(next, parsed.order), activeId));
    },
  };
  return manager;
}

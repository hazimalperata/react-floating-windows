import { clampRect, normalizeLimits } from "./geometry/clamp";
import { createGestures, effectiveSnap, otherRects } from "./gesture";
import {
  buildLayout,
  entryFromWindow,
  entryPatch,
  initialWindow,
  parseLayout,
  readLayout,
  readOrder,
  usableRect,
} from "./layout";
import type { ManagerOptions, ManagerState, WindowManager, WindowState } from "./manager-types";
import {
  activateWindow,
  applyOrder,
  cascadeAll,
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
  sameRect,
  settleActive,
  snapPatch,
  tileAll,
} from "./transitions";
import {
  copySize,
  copySnap,
  finite,
  initialRect,
  makeMeta,
  type Meta,
  measured,
  validMax,
  validMin,
  validRatio,
} from "./meta";
import { DEFAULT_CASCADE_OFFSET, DEFAULT_GRAB_AREA, DEFAULT_SNAP } from "./types";
import type { LayoutEntry } from "./layout";
import type { Rect } from "./types";

export function createWindowManager(options: ManagerOptions = {}): WindowManager {
  let state: ManagerState = {
    windows: {},
    ids: [],
    order: [],
    activeId: null,
    bounds: { width: 0, height: 0 },
    gesture: null,
  };
  let settings = {
    keepInBounds: options.keepInBounds ?? "full",
    grabArea: options.grabArea ?? DEFAULT_GRAB_AREA,
    snap: { ...DEFAULT_SNAP, ...options.snap },
    cascadeOffset: options.cascadeOffset ?? DEFAULT_CASCADE_OFFSET,
  };
  let cascaded = 0;

  const listeners = new Set<() => void>();
  const rectListeners = new Map<string, Set<(rect: Rect) => void>>();
  /** The rectangle a DOM layer draws; it equals the committed one except during a gesture. */
  const live = new Map<string, Rect>();
  const metas = new Map<string, Meta>();
  /** Last known state of windows that are not registered right now, by id. */
  const pending = new Map<string, LayoutEntry>();
  const layoutVersion = options.layoutVersion ?? 1;
  for (const [id, entry] of readLayout(options.layout, layoutVersion)) pending.set(id, entry);
  /** The stacking order a layout remembered, bottom first; windows that register from it follow it. */
  let layoutOrder = readOrder(options.layout, layoutVersion);

  /** True when `state` was replaced without telling anyone yet (a gesture cancelled on the way). */
  let unpublished = false;

  /** Returns whether the live rectangle changed. */
  function setLive(id: string, rect: Rect): boolean {
    const current = live.get(id);
    if (current !== undefined && sameRect(current, rect)) return false;
    live.set(id, rect);
    return true;
  }

  function notifyRect(id: string, rect: Rect): void {
    for (const listener of [...(rectListeners.get(id) ?? [])]) listener(rect);
  }

  function commit(next: ManagerState): void {
    if (next === state && !unpublished) return;
    unpublished = false;
    state = next;
    const moved: [string, Rect][] = [];
    for (const id of next.ids) {
      // A window under a gesture is drawn from its live rectangle; the snapshot catches up when it lands.
      if (id === next.gesture?.id) continue;
      const rect = getWindow(next, id)?.rect;
      if (rect !== undefined && setLive(id, rect)) moved.push([id, rect]);
    }
    // Rectangle listeners first: they write to the DOM, and subscribers of the state
    // may read the result. A listener that calls an action runs it to completion, with its
    // own notifications, before the remaining listeners of this round are called, so a later
    // listener can see a newer snapshot than the one that triggered it; `getSnapshot()` is
    // always current.
    for (const [id, rect] of moved) notifyRect(id, rect);
    for (const listener of [...listeners]) listener();
  }

  const fitFor = (s: ManagerState, id: string): Fit => ({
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
      if (setLive(id, rect)) notifyRect(id, rect);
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
  function refit(s: ManagerState): ManagerState {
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
  function update(id: string, recipe: (win: WindowState) => ManagerState): void {
    const win = getWindow(state, id);
    if (win !== undefined) commit(recipe(win));
  }

  /** Geometry and stage actions mean nothing before the first placement. */
  function updatePlaced(id: string, recipe: (win: WindowState) => ManagerState): void {
    update(id, (win) => (win.placed ? recipe(win) : state));
  }

  /** Direct geometry changes would fight the pointer, so they wait until the gesture is over. */
  function updateFree(id: string, recipe: (win: WindowState) => ManagerState): void {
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

  function applyRect(win: WindowState, rect: Rect): ManagerState {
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

  const manager: WindowManager = {
    getSnapshot: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    getRect: (id) => live.get(id),

    subscribeRect(id, listener) {
      const set = rectListeners.get(id) ?? new Set();
      set.add(listener);
      rectListeners.set(id, set);
      return () => {
        set.delete(listener);
        if (set.size === 0 && rectListeners.get(id) === set) rectListeners.delete(id);
      };
    },

    register(config) {
      const { id } = config;
      if (getWindow(state, id) !== undefined) {
        throw new Error(`A window with the id "${id}" is already registered.`);
      }
      const entry = pending.get(id);
      pending.delete(id);
      // An entry saved before the window was ever placed carries no usable rectangle.
      const meta = makeMeta(config, usableRect(entry));
      metas.set(id, meta);
      const win = initialWindow(config, entry);
      const added: ManagerState = {
        ...state,
        windows: { ...state.windows, [id]: win },
        ids: [...state.ids, id],
        order: [...state.order, id],
      };
      commit(
        entry === undefined
          ? // A window that registers open takes focus, as it would if it were opened.
            activateWindow(refit(raise(added, id)), id)
          : // One restored from a layout keeps the place the layout gave it and does not steal focus.
            settleActive({ ...refit(placeByLayout(added, id, layoutOrder)), activeId: null }),
      );

      return () => {
        // After a second registration of the same id this function belongs to a window that is gone.
        if (metas.get(id) !== meta) return;
        quietCancel(id);
        const current = getWindow(state, id);
        if (current === undefined) return;
        pending.set(id, entryFromWindow(current, meta.entryRect));
        // So that the window finds its place in the stack again if it registers later.
        layoutOrder = [
          ...layoutOrder.filter((other) => !state.order.includes(other)),
          ...state.order,
        ];
        metas.delete(id);
        live.delete(id);
        commit(settleActive(removeWindow(state, id)));
      };
    },

    configure(id, patch) {
      const meta = metas.get(id);
      if (meta === undefined || getWindow(state, id) === undefined) return;
      let next = state;
      if ("title" in patch) next = patchWindow(next, id, { title: patch.title });
      if ("snap" in patch) meta.snap = copySnap(patch.snap);
      if ("minSize" in patch || "maxSize" in patch || "aspectRatio" in patch) {
        if ("minSize" in patch && validMin(patch.minSize)) meta.minSize = copySize(patch.minSize);
        if ("maxSize" in patch && validMax(patch.maxSize)) meta.maxSize = copySize(patch.maxSize);
        if ("aspectRatio" in patch && validRatio(patch.aspectRatio)) {
          meta.aspectRatio = patch.aspectRatio;
        }
        const win = getWindow(next, id);
        if (win?.placed === true) {
          next = patchWindow(next, id, { rect: fitRect(win, fitFor(next, id)) });
        }
      }
      if (patch.alwaysOnTop !== undefined) {
        const pinned = patchWindow(next, id, { alwaysOnTop: patch.alwaysOnTop });
        // Only a change of band reorders; setting the same value again must not raise the window.
        next = pinned === next ? next : raise(pinned, id);
      }
      commit(next);
      gestures.refresh();
    },

    setOptions(patch) {
      settings = {
        keepInBounds: patch.keepInBounds ?? settings.keepInBounds,
        grabArea: patch.grabArea ?? settings.grabArea,
        snap: { ...settings.snap, ...patch.snap },
        cascadeOffset: patch.cascadeOffset ?? settings.cascadeOffset,
      };
      commit(refit(state));
      gestures.refresh();
    },

    setBounds(bounds) {
      if (!measured(bounds)) return;
      const same = bounds.width === state.bounds.width && bounds.height === state.bounds.height;
      commit(
        refit(same ? state : { ...state, bounds: { width: bounds.width, height: bounds.height } }),
      );
      gestures.refresh();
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

    snap: (id, zone) =>
      cancelThen(id, () =>
        updatePlaced(id, (win) =>
          win.stage === "minimized" ? state : withPatch(id, snapPatch(win, zone, state.bounds)),
        ),
      ),

    restore: (id) =>
      cancelThen(id, () =>
        updatePlaced(id, (win) => {
          const restored = withPatch(id, restorePatch(win, fitFor(state, id)));
          return win.stage === "minimized" ? activateWindow(restored, id) : restored;
        }),
      ),

    moveTo: (id, point) =>
      updateFree(id, (win) =>
        finite(point.x, point.y) ? applyRect(win, { ...win.rect, x: point.x, y: point.y }) : state,
      ),

    moveBy: (id, delta) =>
      updateFree(id, (win) =>
        finite(delta.x, delta.y)
          ? applyRect(win, { ...win.rect, x: win.rect.x + delta.x, y: win.rect.y + delta.y })
          : state,
      ),

    resizeTo: (id, size) =>
      updateFree(id, (win) =>
        finite(size.width, size.height) && size.width >= 0 && size.height >= 0
          ? applyRect(win, { ...win.rect, width: size.width, height: size.height })
          : state,
      ),

    resizeBy: (id, delta) =>
      updateFree(id, (win) =>
        finite(delta.width, delta.height)
          ? applyRect(win, {
              ...win.rect,
              width: win.rect.width + delta.width,
              height: win.rect.height + delta.height,
            })
          : state,
      ),

    setRect: (id, rect) =>
      updateFree(id, (win) =>
        finite(rect.x, rect.y, rect.width, rect.height) && rect.width >= 0 && rect.height >= 0
          ? applyRect(win, rect)
          : state,
      ),

    beginGesture: gestures.begin,

    tile(gap = 0) {
      quietCancel();
      const spacing = Number.isFinite(gap) && gap >= 0 ? gap : 0;
      commit(measured(state.bounds) ? tileAll(state, spacing) : state);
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
      buildLayout(state, pending, layoutVersion, (id) => metas.get(id)?.entryRect ?? null),

    setLayout(layout) {
      const parsed = parseLayout(layout, layoutVersion);
      if (parsed === null) return;
      quietCancel();
      layoutOrder = parsed.order;
      let next = state;
      for (const [id, entry] of Object.entries(parsed.windows)) {
        const win = getWindow(next, id);
        const meta = metas.get(id);
        if (win === undefined || meta === undefined) {
          pending.set(id, entry);
          continue;
        }
        const fields = entryPatch(entry);
        if (win.placed) {
          const wanted = { ...win, ...fields, rect: usableRect(entry) ?? win.rect };
          next = patchWindow(next, id, { ...fields, rect: fitRect(wanted, fitFor(next, id)) });
        } else {
          next = patchWindow(next, id, fields);
          meta.entryRect = usableRect(entry);
        }
      }
      commit(settleActive({ ...applyOrder(next, parsed.order), activeId: null }));
    },
  };
  return manager;
}

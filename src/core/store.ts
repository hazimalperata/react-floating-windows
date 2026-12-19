import { clampRect, normalizeLimits } from "./geometry/clamp";
import { cascadePosition } from "./geometry/arrange";
import { resolveLength, resolvePosition } from "./geometry/resolve";
import type { Layout, LayoutEntry } from "./layout";
import {
  activateWindow,
  type Fit,
  fitRect,
  getWindow,
  maximizePatch,
  minimizePatch,
  patchWindow,
  raise,
  restorePatch,
  settleActive,
  snapPatch,
} from "./transitions";
import {
  DEFAULT_CASCADE_OFFSET,
  DEFAULT_GRAB_AREA,
  DEFAULT_SNAP,
  type DropTarget,
  type KeepInBounds,
  type Length,
  type Point,
  type PositionValue,
  type Rect,
  type ResizeDirection,
  type RestingStage,
  type Size,
  type SnapOptions,
  type SnapZone,
  type Stage,
} from "./types";

export type WindowConfig = {
  id: string;
  title?: string;
  /** Default false. */
  open?: boolean;
  /** Omitted: the window is cascaded. */
  position?: { x: PositionValue; y: PositionValue };
  size: { width: Length; height: Length };
  minSize?: Size;
  maxSize?: Size;
  aspectRatio?: number;
  alwaysOnTop?: boolean;
  /** Per-window override; `false` turns snapping off. */
  snap?: Partial<SnapOptions> | false;
};

export type WindowState = {
  id: string;
  title: string | undefined;
  open: boolean;
  /** False until the bounds are known and the first position is resolved. */
  placed: boolean;
  /** The committed rectangle; during a gesture the live one comes from `getRect`. */
  rect: Rect;
  stage: Stage;
  zone: SnapZone | null;
  restoreRect: Rect | null;
  prevStage: RestingStage | null;
  alwaysOnTop: boolean;
};

export type GestureState = {
  id: string;
  kind: "move" | "resize";
  direction: ResizeDirection | null;
  dropTarget: DropTarget | null;
};

export type ManagerState = {
  windows: Readonly<Record<string, WindowState>>;
  /** Registration order, used for cycling. */
  ids: readonly string[];
  /** Back to front; always-on-top windows come after all others. */
  order: readonly string[];
  activeId: string | null;
  bounds: Size;
  gesture: GestureState | null;
};

export type ManagerOptions = {
  /** Default "full". */
  keepInBounds?: KeepInBounds;
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  /** Applied to windows as they register. */
  layout?: Layout;
  /** Default 1. A layout of another version is ignored. */
  layoutVersion?: number;
};

export type Gesture = { update(pointer: Point): void; commit(): void; cancel(): void };

export type WindowManager = {
  getSnapshot(): ManagerState;
  subscribe(listener: () => void): () => void;
  getRect(id: string): Rect | undefined;
  subscribeRect(id: string, listener: (rect: Rect) => void): () => void;
  register(config: WindowConfig): () => void;
  configure(
    id: string,
    patch: Partial<
      Pick<WindowConfig, "title" | "minSize" | "maxSize" | "aspectRatio" | "alwaysOnTop" | "snap">
    >,
  ): void;
  setOptions(patch: Omit<ManagerOptions, "layout" | "layoutVersion">): void;
  setBounds(bounds: Size): void;
  open(id: string): void;
  close(id: string): void;
  toggle(id: string): void;
  activate(id: string): void;
  minimize(id: string): void;
  maximize(id: string): void;
  toggleMaximize(id: string): void;
  snap(id: string, zone: SnapZone): void;
  restore(id: string): void;
  moveTo(id: string, point: Point): void;
  moveBy(id: string, delta: Point): void;
  resizeTo(id: string, size: Size): void;
  resizeBy(id: string, delta: Size): void;
  setRect(id: string, rect: Rect): void;
};

/** What the store remembers about a window besides its state: how to place it and its limits. */
type Meta = {
  size: WindowConfig["size"];
  position: WindowConfig["position"];
  minSize: Size | undefined;
  maxSize: Size | undefined;
  aspectRatio: number | undefined;
  /** Not read until gestures arrive: `undefined` inherits the manager's snapping. */
  snap: SnapOptions | false | undefined;
  /** A remembered rectangle waiting for the first measurement; replaces size and position. */
  entryRect: Rect | null;
};

const EMPTY_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 };

const measured = (bounds: Size) => bounds.width > 0 && bounds.height > 0;

const finite = (...numbers: number[]) => numbers.every(Number.isFinite);

const mergeSnap = (snap: WindowConfig["snap"]): SnapOptions | false | undefined =>
  snap === false || snap === undefined ? snap : { ...DEFAULT_SNAP, ...snap };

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
  /** The rectangle a DOM layer draws; it equals the committed one until gestures exist. */
  const live = new Map<string, Rect>();
  const metas = new Map<string, Meta>();
  /** Last known state of windows that are not registered right now, by id. */
  const pending = new Map<string, LayoutEntry>();
  if (options.layout?.version === (options.layoutVersion ?? 1)) {
    for (const [id, entry] of Object.entries(options.layout.windows)) pending.set(id, entry);
  }

  function commit(next: ManagerState): void {
    if (next === state) return;
    const previous = state;
    state = next;
    const moved: [string, Rect][] = [];
    for (const id of next.ids) {
      const rect = getWindow(next, id)?.rect;
      if (rect !== undefined && rect !== getWindow(previous, id)?.rect) {
        live.set(id, rect);
        moved.push([id, rect]);
      }
    }
    // Rectangle listeners first: they write to the DOM, and subscribers of the state
    // may read the result.
    for (const [id, rect] of moved) {
      for (const listener of [...(rectListeners.get(id) ?? [])]) listener(rect);
    }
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

  /** The first rectangle of a window: remembered, or resolved from its config. */
  function initialRect(s: ManagerState, win: WindowState, meta: Meta): Rect {
    const fit = fitFor(s, win.id);
    if (meta.entryRect !== null) return fitRect({ ...win, rect: meta.entryRect }, fit);
    const { bounds } = s;
    const wanted = {
      width: resolveLength(meta.size.width, bounds.width),
      height: resolveLength(meta.size.height, bounds.height),
    };
    // Limits first so that "center" and "50%" are resolved against the real size.
    const size = clampRect({ x: 0, y: 0, ...wanted }, bounds, "full", fit.limits);
    const point =
      meta.position === undefined
        ? cascadePosition(cascaded++, size, bounds, settings.cascadeOffset)
        : {
            x: resolvePosition(meta.position.x, bounds.width, size.width),
            y: resolvePosition(meta.position.y, bounds.height, size.height),
          };
    return fitRect({ ...win, rect: { ...point, width: size.width, height: size.height } }, fit);
  }

  /** Places windows that are waiting for bounds and re-fits the others. */
  function refit(s: ManagerState): ManagerState {
    if (!measured(s.bounds)) return s;
    let next = s;
    for (const id of s.ids) {
      const win = getWindow(next, id);
      const meta = metas.get(id);
      if (win === undefined || meta === undefined) continue;
      if (win.placed) {
        next = patchWindow(next, id, { rect: fitRect(win, fitFor(next, id)) });
      } else {
        next = patchWindow(next, id, { placed: true, rect: initialRect(next, win, meta) });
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
      return () => void set.delete(listener);
    },

    register(config) {
      const { id } = config;
      if (getWindow(state, id) !== undefined) {
        throw new Error(`A window with the id "${id}" is already registered.`);
      }
      const entry = pending.get(id);
      pending.delete(id);
      const meta: Meta = {
        size: config.size,
        position: config.position,
        minSize: config.minSize,
        maxSize: config.maxSize,
        aspectRatio: config.aspectRatio,
        snap: mergeSnap(config.snap),
        // An entry saved before the window was ever placed carries no usable rectangle.
        entryRect:
          entry !== undefined && entry.rect.width > 0 && entry.rect.height > 0 ? entry.rect : null,
      };
      metas.set(id, meta);
      const win: WindowState = {
        id,
        title: config.title,
        open: entry?.open ?? config.open ?? false,
        placed: false,
        rect: EMPTY_RECT,
        stage: entry?.stage ?? "normal",
        zone: entry?.zone ?? null,
        restoreRect: entry?.restoreRect ?? null,
        prevStage: entry?.prevStage ?? null,
        alwaysOnTop: config.alwaysOnTop ?? false,
      };
      const added: ManagerState = {
        ...state,
        windows: { ...state.windows, [id]: win },
        ids: [...state.ids, id],
        order: [...state.order, id],
      };
      // A window that registers open takes focus, as it would if it were opened.
      commit(activateWindow(refit(raise(added, id)), id));

      return () => {
        // After a second registration of the same id this function belongs to a window that is gone.
        if (metas.get(id) !== meta) return;
        const current = getWindow(state, id);
        if (current === undefined) return;
        pending.set(id, {
          open: current.open,
          rect: current.placed ? current.rect : (meta.entryRect ?? EMPTY_RECT),
          stage: current.stage,
          zone: current.zone,
          restoreRect: current.restoreRect,
          prevStage: current.prevStage,
        });
        metas.delete(id);
        rectListeners.delete(id);
        live.delete(id);
        commit(
          settleActive({
            ...state,
            windows: Object.fromEntries(
              Object.entries(state.windows).filter(([key]) => key !== id),
            ),
            ids: state.ids.filter((other) => other !== id),
            order: state.order.filter((other) => other !== id),
          }),
        );
      };
    },

    configure(id, patch) {
      const meta = metas.get(id);
      if (meta === undefined || getWindow(state, id) === undefined) return;
      let next = state;
      if ("title" in patch) next = patchWindow(next, id, { title: patch.title });
      if ("snap" in patch) meta.snap = mergeSnap(patch.snap);
      if ("minSize" in patch || "maxSize" in patch || "aspectRatio" in patch) {
        if ("minSize" in patch) meta.minSize = patch.minSize;
        if ("maxSize" in patch) meta.maxSize = patch.maxSize;
        if ("aspectRatio" in patch) meta.aspectRatio = patch.aspectRatio;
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
    },

    setOptions(patch) {
      settings = {
        keepInBounds: patch.keepInBounds ?? settings.keepInBounds,
        grabArea: patch.grabArea ?? settings.grabArea,
        snap: { ...settings.snap, ...patch.snap },
        cascadeOffset: patch.cascadeOffset ?? settings.cascadeOffset,
      };
      commit(refit(state));
    },

    setBounds(bounds) {
      if (!measured(bounds)) return;
      const same = bounds.width === state.bounds.width && bounds.height === state.bounds.height;
      commit(
        refit(same ? state : { ...state, bounds: { width: bounds.width, height: bounds.height } }),
      );
    },

    open: (id) =>
      update(id, (win) => {
        const opened = patchWindow(state, id, { open: true, ...unminimize(win) });
        return activateWindow(opened, id);
      }),

    close: (id) => update(id, () => settleActive(patchWindow(state, id, { open: false }))),

    toggle(id) {
      if (getWindow(state, id)?.open === true) manager.close(id);
      else manager.open(id);
    },

    activate: (id) => update(id, () => activateWindow(state, id)),

    minimize: (id) => updatePlaced(id, (win) => settleActive(withPatch(id, minimizePatch(win)))),

    maximize: (id) => updatePlaced(id, (win) => withPatch(id, maximizePatch(win, state.bounds))),

    toggleMaximize(id) {
      if (getWindow(state, id)?.stage === "maximized") manager.restore(id);
      else manager.maximize(id);
    },

    snap: (id, zone) =>
      updatePlaced(id, (win) =>
        win.stage === "minimized" ? state : withPatch(id, snapPatch(win, zone, state.bounds)),
      ),

    restore: (id) =>
      updatePlaced(id, (win) => {
        const restored = withPatch(id, restorePatch(win, fitFor(state, id)));
        return win.stage === "minimized" ? activateWindow(restored, id) : restored;
      }),

    moveTo: (id, point) =>
      updatePlaced(id, (win) =>
        finite(point.x, point.y) ? applyRect(win, { ...win.rect, x: point.x, y: point.y }) : state,
      ),

    moveBy: (id, delta) =>
      updatePlaced(id, (win) =>
        finite(delta.x, delta.y)
          ? applyRect(win, { ...win.rect, x: win.rect.x + delta.x, y: win.rect.y + delta.y })
          : state,
      ),

    resizeTo: (id, size) =>
      updatePlaced(id, (win) =>
        finite(size.width, size.height) && size.width >= 0 && size.height >= 0
          ? applyRect(win, { ...win.rect, width: size.width, height: size.height })
          : state,
      ),

    resizeBy: (id, delta) =>
      updatePlaced(id, (win) =>
        finite(delta.width, delta.height)
          ? applyRect(win, {
              ...win.rect,
              width: win.rect.width + delta.width,
              height: win.rect.height + delta.height,
            })
          : state,
      ),

    setRect: (id, rect) =>
      updatePlaced(id, (win) =>
        finite(rect.x, rect.y, rect.width, rect.height) && rect.width >= 0 && rect.height >= 0
          ? applyRect(win, rect)
          : state,
      ),
  };
  return manager;
}

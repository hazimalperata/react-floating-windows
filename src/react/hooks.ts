import { useCallback, useContext, useMemo } from "react";
import {
  getWindow,
  type WindowManagerState,
  type Point,
  type Rect,
  type Size,
  type SnapZone,
  type Stage,
  type WindowManagerStore,
} from "../core";
import { useManagerContext, WindowContext } from "./context";
import { useStoreSelector } from "./useStoreSelector";

export type WindowInfo = {
  id: string;
  title: string | undefined;
  isOpen: boolean;
  isActive: boolean;
  stage: Stage;
};

export function useWindowManager(): WindowManagerStore {
  return useManagerContext("useWindowManager()").store;
}

function sameElements(a: readonly WindowInfo[], b: readonly WindowInfo[]): boolean {
  return a.length === b.length && b.every((info, i) => info === a[i]);
}

function selectWindows(
  state: WindowManagerState,
  previous?: readonly WindowInfo[],
): readonly WindowInfo[] {
  const before = new Map(previous?.map((info) => [info.id, info]));
  const next = state.ids.map((id): WindowInfo => {
    const win = state.windows[id];
    const info: WindowInfo = {
      id,
      title: win?.title,
      isOpen: win?.open ?? false,
      isActive: state.activeId === id,
      stage: win?.stage ?? "normal",
    };
    const old = before.get(id);
    const same =
      old !== undefined &&
      old.title === info.title &&
      old.isOpen === info.isOpen &&
      old.isActive === info.isActive &&
      old.stage === info.stage;
    return same ? old : info;
  });
  // Keeping the array itself makes `useWindows()` a stable value while nothing changed.
  return previous !== undefined && sameElements(previous, next) ? previous : next;
}

/** Every registered window, in registration order. */
export function useWindows(): readonly WindowInfo[] {
  const store = useWindowManager();
  return useStoreSelector(store, selectWindows);
}

export type UseWindowResult = {
  id: string;
  title: string | undefined;
  isOpen: boolean;
  isActive: boolean;
  isDragging: boolean;
  isResizing: boolean;
  stage: Stage;
  zone: SnapZone | null;
  /** The committed rectangle; during a gesture the live one is on the frame's CSS variables. */
  rect: Rect;
  open: () => void;
  close: () => void;
  toggle: () => void;
  activate: () => void;
  minimize: () => void;
  maximize: () => void;
  toggleMaximize: () => void;
  restore: () => void;
  snap: (zone: SnapZone) => void;
  moveTo: (point: Point) => void;
  moveBy: (delta: Point) => void;
  resizeTo: (size: Size) => void;
  resizeBy: (delta: Size) => void;
  setRect: (rect: Rect) => void;
  reveal: () => void;
};

type WindowReading = Omit<
  UseWindowResult,
  | "open"
  | "close"
  | "toggle"
  | "activate"
  | "minimize"
  | "maximize"
  | "toggleMaximize"
  | "restore"
  | "snap"
  | "moveTo"
  | "moveBy"
  | "resizeTo"
  | "resizeBy"
  | "setRect"
  | "reveal"
>;

const ZERO_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 };

function sameReading(a: WindowReading, b: WindowReading): boolean {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.isOpen === b.isOpen &&
    a.isActive === b.isActive &&
    a.isDragging === b.isDragging &&
    a.isResizing === b.isResizing &&
    a.stage === b.stage &&
    a.zone === b.zone &&
    a.rect === b.rect
  );
}

/**
 * One window's state and actions. Without an id it is the window of the enclosing
 * `Window.Root`. A window that is not registered reads as closed, and the actions do
 * nothing (the store ignores ids it does not know). The result is the same object until
 * something it reports changes, and the actions keep their identity.
 */
export function useWindow(id?: string): UseWindowResult {
  const store = useWindowManager();
  const inRoot = useContext(WindowContext);
  const windowId = id ?? inRoot?.id;
  if (windowId === undefined) {
    throw new Error("useWindow() needs an id when it is used outside a <Window.Root>");
  }

  const select = useCallback(
    (state: WindowManagerState): WindowReading => {
      const win = getWindow(state, windowId);
      return {
        id: windowId,
        title: win?.title,
        isOpen: win?.open ?? false,
        isActive: win !== undefined && win.open && state.activeId === windowId,
        isDragging: state.gesture?.id === windowId && state.gesture.kind === "move",
        isResizing: state.gesture?.id === windowId && state.gesture.kind === "resize",
        stage: win?.stage ?? "normal",
        zone: win?.zone ?? null,
        rect: win?.rect ?? ZERO_RECT,
      };
    },
    [windowId],
  );
  const reading = useStoreSelector(store, select, sameReading);

  // Created once per store and id, so they can sit in a dependency array.
  const actions = useMemo(
    () => ({
      open: () => store.open(windowId),
      close: () => store.close(windowId),
      toggle: () => store.toggle(windowId),
      activate: () => store.activate(windowId),
      minimize: () => store.minimize(windowId),
      maximize: () => store.maximize(windowId),
      toggleMaximize: () => store.toggleMaximize(windowId),
      restore: () => store.restore(windowId),
      snap: (zone: SnapZone) => store.snap(windowId, zone),
      moveTo: (point: Point) => store.moveTo(windowId, point),
      moveBy: (delta: Point) => store.moveBy(windowId, delta),
      resizeTo: (size: Size) => store.resizeTo(windowId, size),
      resizeBy: (delta: Size) => store.resizeBy(windowId, delta),
      setRect: (rect: Rect) => store.setRect(windowId, rect),
      reveal: () => store.reveal(windowId),
    }),
    [store, windowId],
  );

  // One object while the reading is the same, so the result can sit in a dependency array.
  return useMemo(() => ({ ...reading, ...actions }), [reading, actions]);
}

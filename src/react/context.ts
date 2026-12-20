import { createContext, useCallback, useContext, type Dispatch, type SetStateAction } from "react";
import type { ManagerState, SnapOptions, SnapZone, Stage, WindowManager } from "../core";
import type { Labels } from "./labels";
import { useStoreSelector } from "./useStoreSelector";

export type ManagerContextValue = {
  store: WindowManager;
  labels: Labels;
  cycleKey: string | false;
  /** State: set when the surface mounts, so parts re-render when it appears. */
  surface: HTMLElement | null;
  /**
   * Registers or clears the surface. Throws in development when a second surface registers;
   * in production the second one is ignored. Returns whether the element was accepted.
   */
  setSurface: (element: HTMLElement | null) => boolean;
  /** Frame elements by window id, for focusing. */
  frames: Map<string, HTMLElement>;
  /**
   * The trigger that is about to open a window, by window id. Safari does not focus a button
   * when it is clicked, so `document.activeElement` cannot tell which trigger it was.
   */
  openerHints: Map<string, HTMLElement>;
  /** A no-op until the live region exists. */
  announce: (message: string) => void;
  /** The id of the title bar's help text, which title bars point `aria-describedby` at. */
  helpId: string;
  /**
   * The snap options the root was given, for the keyboard step. Unknown (undefined) when the
   * store was created outside, since the root then ignores its option props.
   */
  snap: Partial<SnapOptions> | undefined;
  /** Unique per manager root, so DOM ids built from window ids do not collide across managers. */
  idPrefix: string;
};

/** The DOM id of a window's frame. Triggers point `aria-controls` at it. */
export function frameDomId(idPrefix: string, windowId: string): string {
  return `${idPrefix}-window-${encodeURIComponent(windowId)}`;
}

export const ManagerContext = createContext<ManagerContextValue | null>(null);

export function useManagerContext(part: string): ManagerContextValue {
  const value = useContext(ManagerContext);
  if (value === null) throw new Error(`${part} must be used inside <WindowManager.Root>`);
  return value;
}

export type WindowContextValue = {
  id: string;
  draggable: boolean;
  resizable: boolean;
  closeOnEscape: boolean;
  keepMounted: boolean;
  /** The window's own snap override, for the keyboard step. */
  snap: Partial<SnapOptions> | false | undefined;
  /** Set by `Window.Title`; the frame uses it as `aria-labelledby`. */
  titleId: string | undefined;
  /** A state setter: a title clears the id only while the id is still its own. */
  setTitleId: Dispatch<SetStateAction<string | undefined>>;
  /** Controlled: only calls `onOpenChange`. Uncontrolled: changes the store. */
  requestOpen: (open: boolean) => void;
};

export const WindowContext = createContext<WindowContextValue | null>(null);

export function useWindowContext(part: string): WindowContextValue {
  const value = useContext(WindowContext);
  if (value === null) throw new Error(`${part} must be used inside <Window.Root>`);
  return value;
}

/** What every window part reports about its window, as data attributes and to `className`/`style`. */
export type WindowPartState = {
  id: string;
  open: boolean;
  active: boolean;
  topmost: boolean;
  stage: Stage;
  zone: SnapZone | null;
  dragging: boolean;
  resizing: boolean;
};

function sameState(a: WindowPartState, b: WindowPartState): boolean {
  return (
    a.id === b.id &&
    a.open === b.open &&
    a.active === b.active &&
    a.topmost === b.topmost &&
    a.stage === b.stage &&
    a.zone === b.zone &&
    a.dragging === b.dragging &&
    a.resizing === b.resizing
  );
}

/** Own-property lookup, so an id such as "constructor" does not find the prototype's. */
export function findWindow(state: ManagerState, id: string) {
  return Object.hasOwn(state.windows, id) ? state.windows[id] : undefined;
}

/** The topmost window is the last open one in the stacking order. */
function isTopmost(state: ManagerState, id: string): boolean {
  for (let i = state.order.length - 1; i >= 0; i--) {
    const other = state.order[i];
    if (other !== undefined && findWindow(state, other)?.open === true) return other === id;
  }
  return false;
}

/** The state of one window as parts see it. An unknown id is a closed, normal window. */
export function useWindowPartState(id: string): WindowPartState {
  const { store } = useManagerContext("Window part");
  const select = useCallback(
    (state: ManagerState): WindowPartState => {
      const win = findWindow(state, id);
      const open = win?.open ?? false;
      return {
        id,
        open,
        active: open && state.activeId === id,
        topmost: open && isTopmost(state, id),
        stage: win?.stage ?? "normal",
        zone: win?.zone ?? null,
        dragging: state.gesture?.id === id && state.gesture.kind === "move",
        resizing: state.gesture?.id === id && state.gesture.kind === "resize",
      };
    },
    [id],
  );
  return useStoreSelector(store, select, sameState);
}

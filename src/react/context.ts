import { createContext, useCallback, useContext, type Dispatch, type SetStateAction } from "react";
import {
  getWindow,
  type SnapZone,
  type Stage,
  type WindowManagerState,
  type WindowManagerStore,
} from "../core";
import type { Labels } from "./labels";
import { useStoreSelector } from "./useStoreSelector";

export type ManagerContextValue = {
  store: WindowManagerStore;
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
   * The element that asked to open a window, by window id. Safari does not focus a button when
   * it is clicked, so `document.activeElement` cannot tell which trigger it was. A hint is a
   * claim about one open: see `hintOpener`.
   */
  openerHints: Map<string, HTMLElement>;
  /** Why a window is being activated in the current task, for the focus rules; see `noteActivation`. */
  activations: Map<string, ActivationCause>;
  /**
   * The `minimizeTarget` triggers by window id, in the order they mounted; the one added last
   * wins. See `addTarget`.
   */
  targets: Map<string, HTMLElement[]>;
  /**
   * False until the root's first commit is done. A window that registers before that was there
   * when the page loaded and takes no focus; one that registers later arrived, as if opened.
   */
  mounted: { readonly current: boolean };
  /** A no-op until the live region exists. */
  announce: (message: string) => void;
  /** The id of the title bar's help text, which title bars point `aria-describedby` at. */
  helpId: string;
  /** Unique per manager root, so DOM ids built from window ids do not collide across managers. */
  idPrefix: string;
};

/**
 * Records who asked to open a window. The next open of that window that the store reports
 * uses it; if a task passes without one (a parent that refused, or decides later), it is
 * dropped, and the open that comes then records whatever has focus at that moment.
 */
export function hintOpener(hints: Map<string, HTMLElement>, id: string, element: HTMLElement) {
  hints.set(id, element);
  setTimeout(() => {
    if (hints.get(id) === element) hints.delete(id);
  }, 0);
}

/** Pushes `element` on `id`'s list; the returned function splices it out and drops an empty list. */
export function addTarget(
  targets: Map<string, HTMLElement[]>,
  id: string,
  element: HTMLElement,
): () => void {
  const list = targets.get(id) ?? [];
  list.push(element);
  targets.set(id, list);
  return () => {
    const at = list.indexOf(element);
    if (at !== -1) list.splice(at, 1);
    if (list.length === 0 && targets.get(id) === list) targets.delete(id);
  };
}

/**
 * `"press"`: a pointer press inside the window; the browser puts focus where it landed.
 * `"cycle"`: the cycle key; focus goes into the window even when `initialFocus` is false.
 * `"inherit"`: nothing asked for the window; it became active only because the active window
 * closed or was minimized while focus was somewhere else on the page, which keeps it.
 */
export type ActivationCause = "press" | "cycle" | "inherit";

/** Records why a window is being activated. The note lasts for the rest of the current task. */
export function noteActivation(
  causes: Map<string, ActivationCause>,
  id: string,
  cause: ActivationCause,
) {
  causes.set(id, cause);
  setTimeout(() => {
    if (causes.get(id) === cause) causes.delete(id);
  }, 0);
}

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
  /** Set by `Window.Title`; the frame uses it as `aria-labelledby`. */
  titleId: string | undefined;
  /** The root's `title`: the frame's `aria-label` when there is no title part. */
  title: string | undefined;
  /** A state setter: a title clears the id only while the id is still its own. */
  setTitleId: Dispatch<SetStateAction<string | undefined>>;
  /** Controlled: only calls `onOpenChange`. Uncontrolled: changes the store. */
  requestOpen: (open: boolean) => void;
  /** Called by a handle when its drag or resize ends: a touch gesture moves no focus by itself. */
  focusAfterGesture: () => void;
  /**
   * The same object for the life of one `Window.Root`, and a different one for each. A frame
   * that finds its id taken uses it to tell a second frame of its own root (a mistake it warns
   * about) from the frame of another root with the same id (which that root reports).
   */
  root: object;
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

/** The topmost window is the last open one in the stacking order. */
function isTopmost(state: WindowManagerState, id: string): boolean {
  for (let i = state.order.length - 1; i >= 0; i--) {
    const other = state.order[i];
    if (other !== undefined && getWindow(state, other)?.open === true) return other === id;
  }
  return false;
}

/** The state an exiting frame shows, for the parts inside it; null otherwise. */
export const FrameStateContext = createContext<WindowPartState | null>(null);

/**
 * The state of one window as parts see it. An unknown id is a closed, normal window. Inside an
 * exiting frame it is the state the frame froze, so the parts do not change while it leaves.
 */
export function useWindowPartState(id: string): WindowPartState {
  const { store } = useManagerContext("Window part");
  const frozen = useContext(FrameStateContext);
  const select = useCallback(
    (state: WindowManagerState): WindowPartState => {
      const win = getWindow(state, id);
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
  const live = useStoreSelector(store, select, sameState);
  return frozen?.id === id ? frozen : live;
}

import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type Ref,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { getWindow, type WindowManagerState, type Rect } from "../../core";
import {
  FrameStateContext,
  frameDomId,
  noteActivation,
  useManagerContext,
  useWindowContext,
  useWindowPartState,
  type WindowPartState,
} from "../context";
import { isDevelopment, warnOnce } from "../isDevelopment";
import { useRenderElement, type PartProps } from "../render";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStoreSelector } from "../useStoreSelector";
import { stateAttributes } from "./attributes";
import {
  initialPresence,
  isShown,
  nextPresence,
  waitForExit,
  type Enter,
  type Exit,
} from "./presence";
import { targetTransform, writeTarget } from "./minimizeTarget";

/** The frame's `id` attribute belongs to the library: triggers point `aria-controls` at it. */
export type WindowFrameProps = Omit<PartProps<WindowPartState>, "id"> & {
  /**
   * Default true: a minimized window is taken out of the layout. A minimizing frame stays until
   * the animations on it finish.
   */
  hideWhenMinimized?: boolean;
};

const OWN_STYLE: CSSProperties = { boxSizing: "border-box", pointerEvents: "auto" };

/** The `Window.Root` each registered frame belongs to (`WindowContextValue.root`). */
const frameRoots = new WeakMap<HTMLElement, object>();

/** The rectangle each frame shows: what a minimize or a restore measures its target from. */
const shownRects = new WeakMap<HTMLElement, Rect>();

/** Written from the rectangle listener, not by React: a gesture must not re-render anything. */
function writeRect(node: HTMLElement, rect: Rect): void {
  shownRects.set(node, rect);
  node.style.setProperty("--window-x", `${rect.x}px`);
  node.style.setProperty("--window-y", `${rect.y}px`);
  node.style.setProperty("--window-width", `${rect.width}px`);
  node.style.setProperty("--window-height", `${rect.height}px`);
}

type BodyProps = {
  props: Omit<WindowFrameProps, "hideWhenMinimized">;
  hideWhenMinimized: boolean;
  forwardedRef: Ref<HTMLElement>;
  state: WindowPartState;
  /** The window's place in the stacking order, from 1. */
  z: number;
  placed: boolean;
  hidden: boolean;
  /** Set while the frame stays on screen to finish its animations after a close or a minimize. */
  exit: Exit | null;
  onExitEnd: () => void;
  /** Set for the first frame after the window is shown again. */
  enter: Enter | null;
  onEnterEnd: () => void;
};

function FrameBody({
  props,
  hideWhenMinimized,
  forwardedRef,
  state,
  z,
  placed,
  hidden,
  exit,
  onExitEnd,
  enter,
  onEnterEnd,
}: BodyProps) {
  const { store, frames, idPrefix, cycleKey, activations, targets, surface } =
    useManagerContext("Window.Frame");
  const { id, titleId, title, closeOnEscape, requestOpen, root } = useWindowContext("Window.Frame");
  const element = useRef<HTMLElement | null>(null);

  // A dialog needs a name. A title part gives it one in a layout effect of its own, so the
  // check waits for the end of the task and reads the attributes the element ended up with,
  // however they were given (a prop, a render element, a render function).
  useEffect(() => {
    if (!isDevelopment()) return;
    const timer = setTimeout(() => {
      const node = element.current;
      if (!node?.isConnected) return;
      const label = node.getAttribute("aria-label");
      if ((label !== null && label.trim() !== "") || node.hasAttribute("aria-labelledby")) return;
      warnOnce(
        store,
        `name:${id}`,
        `the window "${id}" has no accessible name. Give it a <Window.Title>, a title on its <Window.Root>, or an aria-label or aria-labelledby on its <Window.Frame>.`,
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [store, id]);

  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (node === null) return;
    const rect = store.getRect(id);
    if (rect !== undefined) writeRect(node, rect);
    // Not while the window is not shown: a frame that is leaving keeps the rectangle it had.
    const unsubscribe = store.subscribeRect(id, (next) => {
      const win = getWindow(store.getSnapshot(), id);
      if (win !== undefined && isShown(win.open, win.stage, hideWhenMinimized)) {
        writeRect(node, next);
      }
    });
    // The first frame of a window stays its frame: a second one (a mistake) must not take the
    // place focus goes to. A frame of another root with the same id is that root's to report.
    const existing = frames.get(id);
    if (existing === undefined) {
      frames.set(id, node);
      frameRoots.set(node, root);
    } else if (existing !== node && frameRoots.get(existing) === root) {
      warnOnce(
        store,
        `frames:${id}`,
        `a second <Window.Frame> rendered in the window "${id}". A <Window.Root> has one frame; the first one is used.`,
      );
    }
    return () => {
      unsubscribe();
      if (frames.get(id) === node) frames.delete(id);
    };
  }, [store, frames, id, root, hideWhenMinimized]);

  // What the listener skipped while the window was not shown is written when it shows again.
  const showing = !hidden && exit === null;
  useIsomorphicLayoutEffect(() => {
    if (!showing) return;
    const node = element.current;
    const rect = store.getRect(id);
    if (node !== null && rect !== undefined) writeRect(node, rect);
  }, [showing, store, id]);

  // The target is measured and written before React commits the change, from this listener: the
  // store calls it inside the action. At a restore the frame is still `display: none`, so no
  // style of the new state is computed before the variables are there, and a transition on
  // `translate` or `scale` starts from the target instead of from the variables' fallback.
  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (node === null || surface === null) return;
    const read = () => {
      const win = getWindow(store.getSnapshot(), id);
      return {
        shown: win !== undefined && isShown(win.open, win.stage, hideWhenMinimized),
        minimized: win?.open === true && win.stage === "minimized",
      };
    };
    let before = read();
    return store.subscribe(() => {
      const now = read();
      if (before.shown && !now.shown && now.minimized) {
        // A minimize exit is about to start: the frame shows the rectangle it has.
        const rect = shownRects.get(node);
        if (rect !== undefined) writeTarget(node, targetTransform(targets.get(id), surface, rect));
      } else if (!before.shown && before.minimized && now.shown) {
        // A restore entry is about to start, unless the frame never left the screen: a minimize
        // and a restore in one task end with the frame shown as before, with no entry to carry
        // the variables, and they must not stay on it.
        const rect = store.getRect(id);
        if (node.style.display !== "none") writeTarget(node, null);
        else if (rect !== undefined) {
          writeTarget(node, targetTransform(targets.get(id), surface, rect));
        }
      }
      before = now;
    });
  }, [store, targets, surface, id, hideWhenMinimized]);

  // An exit ends when the animations on the frame have finished; with none it ends at once.
  useIsomorphicLayoutEffect(() => {
    if (exit === null) return;
    const node = element.current;
    if (node === null) {
      onExitEnd();
      return;
    }
    // A DOM property: React 18 and 19 treat the prop differently. A frame the consumer made
    // inert stays inert when the exit ends.
    const wasInert = node.inert;
    node.inert = true;
    const stop = waitForExit(node, onExitEnd, (end) => flushSync(end));
    return () => {
      stop();
      node.inert = wasInert;
      writeTarget(node, null);
    };
  }, [exit, onExitEnd]);

  // The starting style is removed one frame after it was first computed, so a transition runs
  // from it. Not before the frame is placed: it is invisible until then.
  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (enter === null || !placed || node === null) return;
    // The style is computed with the attribute now, so removing it starts transitions in every
    // engine, whenever React commits the removal.
    node.getBoundingClientRect();
    const view = node.ownerDocument.defaultView;
    if (view === null) return;
    // At once, not when React gets to it: React 18 drops an update made during render while an
    // older one still waits on the same state, so a close in between would leave the frame in an
    // exit that never ends.
    const frame = view.requestAnimationFrame(() => flushSync(onEnterEnd));
    return () => {
      view.cancelAnimationFrame(frame);
      // A minimize that interrupts the entry has written its own target already; its exit
      // clears the variables when it ends.
      const win = getWindow(store.getSnapshot(), id);
      if (win?.open === true && win.stage === "minimized") return;
      writeTarget(node, null);
    };
  }, [enter, placed, onEnterEnd, store, id]);

  const activate = () => {
    if (store.getSnapshot().activeId !== id) store.activate(id);
  };

  // A press inside the window activates it, and the browser then puts focus where the press
  // landed (a field, the title bar, or this frame). Moving focus to the frame in between would
  // flash a focus ring and make a screen reader read the dialog before the field. The note
  // lives for the rest of the press' task: `pointerup` may never come.
  const onPointerDownCapture = () => {
    noteActivation(activations, id, "press");
    activate();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    // A key that bubbles out of a window of a nested manager belongs to that manager.
    const target = event.target as Partial<Element>;
    if (
      typeof target.closest === "function" &&
      target.closest("[data-window]") !== event.currentTarget
    ) {
      return;
    }
    if (
      cycleKey !== false &&
      event.key === cycleKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey
    ) {
      // Focus follows the activation, in the window root, also into a window whose
      // `initialFocus` is false: the key is how a keyboard user reaches it. With one window
      // nothing changes, but the key is still ours: the browser would otherwise use it for its
      // own chrome.
      if (event.shiftKey) store.activatePrevious();
      else store.activateNext();
      const next = store.getSnapshot().activeId;
      if (next !== null && next !== id) noteActivation(activations, next, "cycle");
      event.preventDefault();
      return;
    }
    if (
      closeOnEscape &&
      event.key === "Escape" &&
      !event.defaultPrevented &&
      // Escape that cancels an input method's composition belongs to the field being typed in.
      // `keyCode` 229 is how engines without `isComposing` report it.
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229 &&
      // A gesture cancels itself on Escape before this runs; this covers one that has not
      // swallowed the key yet.
      store.getSnapshot().gesture === null
    ) {
      requestOpen(false);
    }
  };

  // These are the properties a consumer's stylesheet or style prop must not change: a class
  // with `display: flex` would show a minimized window, `position: relative` would unplace it.
  // `!important` in a consumer's stylesheet is the one thing inline styles cannot beat, which
  // is why a hidden frame is also `aria-hidden`.
  const lockedStyle = {
    position: "absolute",
    top: 0,
    left: 0,
    transform: "translate3d(var(--window-x), var(--window-y), 0)",
    width: "var(--window-width)",
    height: "var(--window-height)",
    zIndex: "var(--window-z)",
    // Even values only: the snap preview takes the odd one under the dragged window.
    "--window-z": String(z * 2),
    ...(placed ? undefined : { visibility: "hidden" }),
    ...(hidden ? { display: "none" } : undefined),
    ...(exit === null ? undefined : { pointerEvents: "none" }),
  } as CSSProperties;

  const rendered = useRenderElement("div", { ...props, ref: forwardedRef }, state, {
    ref: element,
    props: {
      id: frameDomId(idPrefix, id),
      "aria-hidden": hidden || exit !== null ? "true" : undefined,
      role: "dialog",
      "aria-modal": "false",
      "aria-labelledby": titleId,
      // A title part's visible text wins; without one, the root's `title` names the dialog.
      "aria-label": titleId === undefined ? title : undefined,
      // Focusable by script, so focus can move into the window without joining the tab order.
      tabIndex: -1,
      style: OWN_STYLE,
      onKeyDown,
      onPointerDownCapture,
      onFocusCapture: activate,
    },
    dataAttributes: {
      "data-window": id,
      ...stateAttributes(state),
      "data-ending-style": exit !== null,
      "data-exit": exit ?? undefined,
      "data-starting-style": enter !== null,
      "data-enter": enter ?? undefined,
    },
    lockedStyle,
  });
  return (
    <FrameStateContext.Provider value={exit === null ? null : state}>
      {rendered}
    </FrameStateContext.Provider>
  );
}

/**
 * The window itself. It renders into the manager's surface, and renders nothing until the
 * window is registered and the surface exists, so the server output has no frames. A closing or
 * minimizing frame stays on screen, inert and hidden from assistive technology, until the
 * animations on it finish.
 */
export const Frame = forwardRef<HTMLElement, WindowFrameProps>(function Frame(
  { hideWhenMinimized = true, ...rest },
  ref,
) {
  // A consumer `id` is dropped at runtime too (plain JS, or a spread of props).
  const props = { ...rest } as typeof rest & { id?: string };
  delete props.id;
  const { store, surface } = useManagerContext("Window.Frame");
  const { id, keepMounted } = useWindowContext("Window.Frame");
  const state = useWindowPartState(id);
  const placed = useStoreSelector(
    store,
    useCallback((snapshot: WindowManagerState) => getWindow(snapshot, id)?.placed === true, [id]),
  );
  // 0 while the window is not registered.
  const z = useStoreSelector(
    store,
    useCallback(
      (snapshot: WindowManagerState) =>
        getWindow(snapshot, id) === undefined ? 0 : snapshot.order.indexOf(id) + 1,
      [id],
    ),
  );

  const shown = isShown(state.open, state.stage, hideWhenMinimized);
  const [stored, setStored] = useState(() => initialPresence(state));
  const presence = nextPresence(stored, surface !== null && z !== 0, shown, state);
  // React's documented render-phase update for information from previous renders: no commit.
  if (presence !== stored) setStored(presence);
  const endExit = useCallback(
    () => setStored((p) => (p.exit === null ? p : { ...p, exit: null })),
    [setStored],
  );
  const endEnter = useCallback(
    () => setStored((p) => (p.enter === null ? p : { ...p, enter: null })),
    [setStored],
  );

  if (surface === null || z === 0 || (!state.open && !keepMounted && presence.exit === null)) {
    return null;
  }
  return createPortal(
    <FrameBody
      props={props}
      hideWhenMinimized={hideWhenMinimized}
      forwardedRef={ref}
      state={presence.exit === null ? state : presence.last}
      z={z}
      placed={placed}
      hidden={presence.exit === null && !shown}
      exit={presence.exit}
      onExitEnd={endExit}
      enter={presence.enter}
      onEnterEnd={endEnter}
    />,
    surface,
  );
});

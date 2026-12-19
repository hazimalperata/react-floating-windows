import { forwardRef, useCallback, useRef, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";
import type { ManagerState, Rect } from "../../core";
import {
  findWindow,
  frameDomId,
  useManagerContext,
  useWindowContext,
  useWindowPartState,
  type WindowPartState,
} from "../context";
import { useRenderElement, type PartProps } from "../render";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStoreSelector } from "../useStoreSelector";
import { stateAttributes } from "./attributes";

/** The frame's `id` attribute belongs to the library: triggers point `aria-controls` at it. */
export type WindowFrameProps = Omit<PartProps<WindowPartState>, "id"> & {
  /** Default true: a minimized window is taken out of the layout. */
  hideWhenMinimized?: boolean;
};

const OWN_STYLE: CSSProperties = { boxSizing: "border-box", pointerEvents: "auto" };

/** Written from the rectangle listener, not by React: a gesture must not re-render anything. */
function writeRect(node: HTMLElement, rect: Rect): void {
  node.style.setProperty("--window-x", `${rect.x}px`);
  node.style.setProperty("--window-y", `${rect.y}px`);
  node.style.setProperty("--window-width", `${rect.width}px`);
  node.style.setProperty("--window-height", `${rect.height}px`);
}

type BodyProps = {
  props: Omit<WindowFrameProps, "hideWhenMinimized">;
  forwardedRef: Ref<HTMLElement>;
  state: WindowPartState;
  /** The window's place in the stacking order, from 1. */
  z: number;
  placed: boolean;
  hidden: boolean;
};

function FrameBody({ props, forwardedRef, state, z, placed, hidden }: BodyProps) {
  const { store, frames, idPrefix } = useManagerContext("Window.Frame");
  const { id, titleId } = useWindowContext("Window.Frame");
  const element = useRef<HTMLElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (node === null) return;
    const rect = store.getRect(id);
    if (rect !== undefined) writeRect(node, rect);
    const unsubscribe = store.subscribeRect(id, (next) => writeRect(node, next));
    frames.set(id, node);
    return () => {
      unsubscribe();
      if (frames.get(id) === node) frames.delete(id);
    };
  }, [store, frames, id]);

  const activate = () => {
    if (store.getSnapshot().activeId !== id) store.activate(id);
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
    "--window-z": String(z),
    ...(placed ? undefined : { visibility: "hidden" }),
    ...(hidden ? { display: "none" } : undefined),
  } as CSSProperties;

  return useRenderElement("div", { ...props, ref: forwardedRef }, state, {
    ref: element,
    props: {
      id: frameDomId(idPrefix, id),
      "aria-hidden": hidden ? "true" : undefined,
      role: "dialog",
      "aria-modal": "false",
      "aria-labelledby": titleId,
      // Focusable by script, so focus can move into the window without joining the tab order.
      tabIndex: -1,
      style: OWN_STYLE,
      onPointerDownCapture: activate,
      onFocusCapture: activate,
    },
    dataAttributes: { "data-window": id, ...stateAttributes(state) },
    lockedStyle,
  });
}

/**
 * The window itself. It renders into the manager's surface, and renders nothing until the
 * window is registered and the surface exists, so the server output has no frames.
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
    useCallback((snapshot: ManagerState) => findWindow(snapshot, id)?.placed === true, [id]),
  );
  // 0 while the window is not registered.
  const z = useStoreSelector(
    store,
    useCallback(
      (snapshot: ManagerState) =>
        findWindow(snapshot, id) === undefined ? 0 : snapshot.order.indexOf(id) + 1,
      [id],
    ),
  );

  if (surface === null || z === 0 || (!state.open && !keepMounted)) return null;
  const hidden = (state.stage === "minimized" && hideWhenMinimized) || !state.open;
  return createPortal(
    <FrameBody
      props={props}
      forwardedRef={ref}
      state={state}
      z={z}
      placed={placed}
      hidden={hidden}
    />,
    surface,
  );
});

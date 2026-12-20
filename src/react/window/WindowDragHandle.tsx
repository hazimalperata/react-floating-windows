import {
  forwardRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type Ref,
} from "react";
import {
  findWindow,
  useManagerContext,
  useWindowContext,
  useWindowPartState,
  type WindowPartState,
} from "../context";
import { useRenderElement, type HTMLProps, type PartProps } from "../render";
import { stateAttributes } from "./attributes";
import { isOnControl, useGesture } from "./useGesture";

export type WindowDragHandleProps = PartProps<WindowPartState>;
export type WindowTitleBarProps = WindowDragHandleProps & {
  /** Pixels per arrow key press. Default: the snap grid when one is set, else 16. */
  keyboardStep?: number;
};

const DEFAULT_KEYBOARD_STEP = 16;
const DOUBLE_CLICK_GUARD_MS = 300;

const ARROWS: Record<string, { x: number; y: number } | undefined> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function useDragPart(
  part: string,
  props: WindowDragHandleProps,
  ref: Ref<HTMLElement>,
  extra?: (gesture: { endedWithin: (ms: number) => boolean }) => HTMLProps,
) {
  const { id, draggable } = useWindowContext(part);
  const state = useWindowPartState(id);
  const { onPointerDown, endedWithin } = useGesture({
    kind: "move",
    enabled: draggable,
    threshold: 3,
    ignoreInteractive: true,
  });
  return useRenderElement("div", { ...props, ref }, state, {
    props: { ...extra?.({ endedWithin }), onPointerDown },
    dataAttributes: stateAttributes(state),
    // Without it a touch drag scrolls the page instead of sending pointer moves.
    lockedStyle: { touchAction: "none" },
  });
}

/** An area that moves its window when dragged. Buttons and `data-no-drag` elements inside are left alone. */
export const DragHandle = forwardRef<HTMLElement, WindowDragHandleProps>(
  function DragHandle(props, ref) {
    return useDragPart("Window.DragHandle", props, ref);
  },
);

/**
 * The window's title bar: a drag handle that also takes the keyboard and a double click. It is
 * focusable and has no `role`: the window's name already comes from the dialog, and axe-core
 * does not ask for a role on a focusable element that only has a description.
 */
export const TitleBar = forwardRef<HTMLElement, WindowTitleBarProps>(function TitleBar(
  { keyboardStep, ...props },
  ref,
) {
  const {
    store,
    labels,
    announce,
    helpId,
    snap: managerSnap,
  } = useManagerContext("Window.TitleBar");
  const { id, snap: windowSnap } = useWindowContext("Window.TitleBar");

  // The step of one key press: the consumer's, else the window's effective grid, else 16. A
  // grid the root cannot know (a store created outside) is not used.
  const step = () => {
    if (keyboardStep !== undefined && keyboardStep > 0) return keyboardStep;
    const grid =
      windowSnap === false
        ? null
        : windowSnap !== undefined && "grid" in windowSnap
          ? windowSnap.grid
          : managerSnap?.grid;
    return typeof grid === "number" && grid > 0 ? grid : DEFAULT_KEYBOARD_STEP;
  };

  const toggleMaximize = () => store.toggleMaximize(id);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    // Only the title bar itself: a key pressed in a button, an input or any other child is
    // theirs, and so is a key that came up through a portal.
    if (event.target !== event.currentTarget) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      toggleMaximize();
      return;
    }
    const direction = ARROWS[event.key];
    if (direction === undefined) return;
    event.preventDefault();
    const snapshot = store.getSnapshot();
    const win = findWindow(snapshot, id);
    // A maximized window fills the surface: an arrow key would only take it out of that.
    // A snapped one is freed by the store, the same as by a drag.
    if (win === undefined || !win.open || win.stage === "minimized" || win.stage === "maximized") {
      return;
    }
    if (snapshot.gesture !== null) return;
    const distance = step();
    if (event.shiftKey) {
      store.resizeBy(id, { width: direction.x * distance, height: direction.y * distance });
      const rect = store.getRect(id);
      if (rect !== undefined) announce(labels.resized(rect));
    } else {
      store.moveBy(id, { x: direction.x * distance, y: direction.y * distance });
      const rect = store.getRect(id);
      if (rect !== undefined) announce(labels.moved(rect));
    }
  };

  return useDragPart("Window.TitleBar", props, ref, ({ endedWithin }) => ({
    tabIndex: 0,
    "aria-describedby": helpId,
    onKeyDown,
    onDoubleClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (isOnControl(event.currentTarget, event.target)) return;
      // The press that ends a drag, then a quick second one: not a double click on the bar.
      if (endedWithin(DOUBLE_CLICK_GUARD_MS)) return;
      toggleMaximize();
    },
  }));
});

import { forwardRef, type Ref } from "react";
import { useWindowContext, useWindowPartState, type WindowPartState } from "../context";
import { useRenderElement, type PartProps } from "../render";
import { stateAttributes } from "./attributes";
import { useGesture } from "./useGesture";

export type WindowDragHandleProps = PartProps<WindowPartState>;
export type WindowTitleBarProps = WindowDragHandleProps & {
  /** Pixels per arrow key press. Declared now; the keyboard behaviour arrives with the focus work. */
  keyboardStep?: number;
};

function useDragPart(part: string, props: WindowDragHandleProps, ref: Ref<HTMLElement>) {
  const { id, draggable } = useWindowContext(part);
  const state = useWindowPartState(id);
  const { onPointerDown } = useGesture({
    kind: "move",
    enabled: draggable,
    threshold: 3,
    ignoreInteractive: true,
  });
  return useRenderElement("div", { ...props, ref }, state, {
    props: { onPointerDown },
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

/** The window's title bar: a drag handle that will also take the keyboard and double-click. */
export const TitleBar = forwardRef<HTMLElement, WindowTitleBarProps>(function TitleBar(props, ref) {
  // `keyboardStep` is not a DOM attribute; it is dropped here until the keyboard work uses it.
  const rest: WindowDragHandleProps & { keyboardStep?: number } = { ...props };
  delete rest.keyboardStep;
  return useDragPart("Window.TitleBar", rest, ref);
});

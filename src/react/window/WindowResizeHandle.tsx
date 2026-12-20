import { forwardRef, type CSSProperties, type Ref } from "react";
import type { ResizeDirection } from "../../core";
import { useWindowContext, useWindowPartState, type WindowPartState } from "../context";
import { useRenderElement, type PartProps } from "../render";
import { stateAttributes } from "./attributes";
import { useGesture } from "./useGesture";

export type WindowResizeHandleProps = PartProps<WindowPartState> & {
  /** The edge or corner it sits on and resizes from. */
  direction: ResizeDirection;
};

const EDGE = 8;
const CORNER = 24;

const CURSORS: Record<ResizeDirection, string> = {
  top: "ns-resize",
  bottom: "ns-resize",
  left: "ew-resize",
  right: "ew-resize",
  "top-left": "nwse-resize",
  "bottom-right": "nwse-resize",
  "top-right": "nesw-resize",
  "bottom-left": "nesw-resize",
};

/**
 * Edges sit half outside the frame's border and stop where the corners start, so no two
 * handles overlap and stacking order does not matter.
 */
function placement(direction: ResizeDirection): CSSProperties {
  const out = -EDGE / 2;
  const corner = -CORNER / 2;
  const inset = CORNER / 2;
  switch (direction) {
    case "top":
      return { top: out, left: inset, right: inset, height: EDGE };
    case "bottom":
      return { bottom: out, left: inset, right: inset, height: EDGE };
    case "left":
      return { left: out, top: inset, bottom: inset, width: EDGE };
    case "right":
      return { right: out, top: inset, bottom: inset, width: EDGE };
    case "top-left":
      return { top: corner, left: corner, width: CORNER, height: CORNER };
    case "top-right":
      return { top: corner, right: corner, width: CORNER, height: CORNER };
    case "bottom-left":
      return { bottom: corner, left: corner, width: CORNER, height: CORNER };
    case "bottom-right":
      return { bottom: corner, right: corner, width: CORNER, height: CORNER };
  }
}

type BodyProps = {
  props: Omit<WindowResizeHandleProps, "direction">;
  direction: ResizeDirection;
  forwardedRef: Ref<HTMLElement>;
  state: WindowPartState;
};

function HandleBody({ props, direction, forwardedRef, state }: BodyProps) {
  const { onPointerDown, onDragStart } = useGesture({
    kind: { resize: direction },
    enabled: true,
    threshold: 0,
    ignoreInteractive: false,
  });
  return useRenderElement("div", { ...props, ref: forwardedRef }, state, {
    // The cursor is a default: a consumer's style may replace it.
    props: {
      "aria-hidden": "true",
      onPointerDown,
      onDragStart,
      style: { cursor: CURSORS[direction] },
    },
    dataAttributes: { ...stateAttributes(state), "data-direction": direction },
    lockedStyle: {
      position: "absolute",
      touchAction: "none",
      ...placement(direction),
    },
  });
}

/**
 * One edge or corner that resizes its window. It renders nothing where resizing is not possible:
 * `resizable={false}`, and a maximized or minimized window. A snapped window is resized by the
 * core, which moves the zone line at an edge it shares with a neighbour and releases the window
 * from its zone at any other edge, so its handles stay.
 */
export const ResizeHandle = forwardRef<HTMLElement, WindowResizeHandleProps>(function ResizeHandle(
  { direction, ...props },
  ref,
) {
  const { id, resizable } = useWindowContext("Window.ResizeHandle");
  const state = useWindowPartState(id);
  if (!resizable || state.stage === "maximized" || state.stage === "minimized") return null;
  return <HandleBody props={props} direction={direction} forwardedRef={ref} state={state} />;
});

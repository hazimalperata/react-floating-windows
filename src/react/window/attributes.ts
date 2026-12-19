import type { WindowPartState } from "../context";

/** The state attributes every window part carries; the frame adds `data-window` itself. */
export function stateAttributes(state: WindowPartState) {
  return {
    "data-open": state.open,
    "data-active": state.active,
    "data-topmost": state.topmost,
    "data-dragging": state.dragging,
    "data-resizing": state.resizing,
    "data-stage": state.stage,
    "data-zone": state.zone ?? undefined,
  };
}

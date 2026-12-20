import { isValidElement, type ReactElement, type ReactNode } from "react";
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

/**
 * `type="button"` belongs on a button. A `render` element of another type (an anchor) must not
 * get it; a `render` function gets it in its props and decides.
 */
export function buttonType(render: unknown): "button" | undefined {
  // Only a host tag other than `button` (an anchor) is certain not to want it. A component
  // (a design system's Button) gets it and decides; leaving it out would make the button a
  // submit button inside a form.
  return isValidElement(render) && typeof render.type === "string" && render.type !== "button"
    ? undefined
    : "button";
}

/** A letter or a digit, in any script: what makes a string a name rather than a glyph. */
const WORDLIKE = /[\p{L}\p{N}]/u;

/**
 * Text anywhere in what can be seen without rendering: strings, numbers, arrays, fragments,
 * element children. A string without a letter or a digit ("×", "—", "□", "_") is a glyph, which
 * a screen reader reads badly or not at all, so it does not count.
 */
export function containsText(node: ReactNode): boolean {
  if (typeof node === "string") return WORDLIKE.test(node);
  if (typeof node === "number") return true;
  if (Array.isArray(node)) return node.some((child: ReactNode) => containsText(child));
  if (isValidElement(node)) {
    return containsText((node as ReactElement<{ children?: ReactNode }>).props.children);
  }
  return false;
}

import { forwardRef, useCallback, useContext, type MouseEvent } from "react";
import { getWindow, type WindowManagerState } from "../../core";
import {
  frameDomId,
  hintOpener,
  useManagerContext,
  useWindowPartState,
  WindowContext,
  type WindowPartState,
} from "../context";
import { useRenderElement, type PartProps } from "../render";
import { useStoreSelector } from "../useStoreSelector";
import { buttonType } from "./attributes";

export type WindowTriggerProps = PartProps<WindowPartState, "button"> & {
  /** Needed outside a `Window.Root`; inside one the default is that window. */
  windowId?: string;
  /** Default "open". */
  action?: "open" | "toggle";
};

/** A button that opens (or toggles) a window. */
export const Trigger = forwardRef<HTMLElement, WindowTriggerProps>(function Trigger(
  { windowId, action = "open", ...props },
  ref,
) {
  const { store, surface, idPrefix, openerHints } = useManagerContext("Window.Trigger");
  const inRoot = useContext(WindowContext);
  const targetId = windowId ?? inRoot?.id;
  if (targetId === undefined) {
    throw new Error("Window.Trigger needs a windowId when it is used outside a <Window.Root>");
  }
  const state = useWindowPartState(targetId);
  const registered = useStoreSelector(
    store,
    useCallback(
      (snapshot: WindowManagerState) => getWindow(snapshot, targetId) !== undefined,
      [targetId],
    ),
  );

  const onClick = (event: MouseEvent<HTMLElement>) => {
    const isOpen = getWindow(store.getSnapshot(), targetId)?.open === true;
    const next = action === "toggle" ? !isOpen : true;
    // Focus comes back to this button when the window closes.
    if (next && !isOpen) hintOpener(openerHints, targetId, event.currentTarget);
    if (inRoot?.id === targetId) {
      // Inside its own root the window decides: a controlled one only reports the request.
      inRoot.requestOpen(next);
    } else if (next) {
      store.open(targetId);
    } else {
      store.close(targetId);
    }
  };

  return useRenderElement("button", { ...props, ref }, state, {
    props: {
      type: buttonType(props.render),
      // Only what is true: nothing for a window that does not exist, and a reference only
      // while the frame is in the document.
      "aria-expanded": registered ? (state.open ? "true" : "false") : undefined,
      "aria-controls": state.open && surface !== null ? frameDomId(idPrefix, targetId) : undefined,
      onClick,
    },
    dataAttributes: { "data-open": state.open, "data-active": state.active },
  });
});

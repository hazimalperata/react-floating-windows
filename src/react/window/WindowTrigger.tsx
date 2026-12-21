import { forwardRef, useCallback, useContext, useRef, type MouseEvent } from "react";
import { getWindow, type WindowManagerState } from "../../core";
import {
  addTarget,
  frameDomId,
  hintOpener,
  useManagerContext,
  useWindowPartState,
  WindowContext,
  type WindowPartState,
} from "../context";
import { useRenderElement, type PartProps } from "../render";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStoreSelector } from "../useStoreSelector";
import { runAndAnnounce } from "./announceStage";
import { buttonType } from "./attributes";

export type WindowTriggerProps = PartProps<WindowPartState, "button"> & {
  /** The window this button opens. Needed outside a `Window.Root`; inside one, default that window. */
  windowId?: string;
  /**
   * `"open"` (default) opens the window, or brings it back if it is minimized, and focuses it.
   * `"toggle"` also closes it when it is shown (open and not minimized).
   * `"toggle-minimize"` is a taskbar button: it also minimizes the window when it is shown and
   * the active one. A window that is behind comes forward first.
   */
  action?: "open" | "toggle" | "toggle-minimize";
  /**
   * This button is where its window minimizes into and comes back from: during a minimize exit
   * and a restore's starting style, the frame carries `--window-target-x`, `--window-target-y`,
   * `--window-target-scale-x` and `--window-target-scale-y`. Default `false`.
   */
  minimizeTarget?: boolean;
};

/**
 * A button that opens (or toggles, or minimizes) a window. `aria-expanded` is true while the window is shown:
 * open and not minimized.
 */
export const Trigger = forwardRef<HTMLElement, WindowTriggerProps>(function Trigger(
  { windowId, action = "open", minimizeTarget = false, ...props },
  ref,
) {
  const { store, surface, idPrefix, openerHints, targets, labels, announce } =
    useManagerContext("Window.Trigger");
  const element = useRef<HTMLElement | null>(null);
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
  const shown = state.open && state.stage !== "minimized";

  // Registered whatever the action, and before the window's own frame effects run.
  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (!minimizeTarget || node === null) return;
    return addTarget(targets, targetId, node);
  }, [minimizeTarget, targets, targetId]);

  const onClick = (event: MouseEvent<HTMLElement>) => {
    const snapshot = store.getSnapshot();
    const win = getWindow(snapshot, targetId);
    const isOpen = win?.open === true;
    if (
      action === "toggle-minimize" &&
      isOpen &&
      win.stage !== "minimized" &&
      snapshot.activeId === targetId
    ) {
      // A stage is not the parent's to decide, so a controlled window is not asked.
      runAndAnnounce(store, labels, announce, targetId, "minimize", () => store.minimize(targetId));
      return;
    }
    // The core's `toggle` rule: a minimized window is brought back, not closed.
    const next = action === "toggle" ? !(isOpen && win.stage !== "minimized") : true;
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
    ref: element,
    props: {
      type: buttonType(props.render),
      // Only what is true: nothing for a window that does not exist, and a reference only
      // while the window is shown (a minimized frame is hidden, or not there at all).
      "aria-expanded": registered ? (shown ? "true" : "false") : undefined,
      "aria-controls": shown && surface !== null ? frameDomId(idPrefix, targetId) : undefined,
      onClick,
    },
    dataAttributes: { "data-open": state.open, "data-active": state.active },
  });
});

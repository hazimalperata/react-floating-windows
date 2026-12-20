import { useCallback, useEffect, useRef } from "react";
import { getWindow, type WindowManagerState } from "../../core";
import { hintOpener, useManagerContext } from "../context";
import { useStoreSelector } from "../useStoreSelector";

/**
 * Where focus goes when a window is activated, opened or closed. It lives in the window root
 * and not in the frame, because the frame comes and goes with the open state while the root
 * knows what "after mount" means.
 *
 * - A window that becomes active after mount takes focus into its frame, unless focus is
 *   already inside it, or the activation is the start of a pointer press inside the frame
 *   (the browser then focuses what was pressed).
 * - The element that had focus when the window opened gets it back when the window closes,
 *   if focus is then nowhere or was inside the closing window.
 *
 * Returns `requestOpener`, which the code path that asks for an open calls while the trigger
 * is still the focused element.
 */
export function useWindowFocus(id: string): { requestOpener: () => void } {
  const { store, surface, frames, openerHints, presses } = useManagerContext("Window.Root");
  const registered = useStoreSelector(
    store,
    useCallback((state: WindowManagerState) => getWindow(state, id) !== undefined, [id]),
  );
  const open = useStoreSelector(
    store,
    useCallback((state: WindowManagerState) => getWindow(state, id)?.open === true, [id]),
  );
  const active = useStoreSelector(
    store,
    useCallback(
      (state: WindowManagerState) => getWindow(state, id)?.open === true && state.activeId === id,
      [id],
    ),
  );

  /** The element to give focus back to: a claim about the current open, set by each open. */
  const opener = useRef<HTMLElement | null>(null);
  /** Whether focus was inside the frame at the moment the window closed. */
  const closedWithFocus = useRef(false);

  /** The focused element, unless it is nothing, or the window's own. `null` otherwise. */
  const focusedElsewhere = useCallback((): HTMLElement | null => {
    const frame = frames.get(id);
    const doc = frame?.ownerDocument ?? surface?.ownerDocument;
    if (doc === undefined) return null;
    const focused = doc.activeElement as HTMLElement | null;
    if (focused === null || focused === doc.body || focused === doc.documentElement) return null;
    return frame?.contains(focused) === true ? null : focused;
  }, [frames, surface, id]);

  // Called while the trigger still has focus, before the parent of a controlled window has
  // decided. The hint is dropped a task later if no open came of it.
  const requestOpener = useCallback(() => {
    if (openerHints.has(id)) return;
    const focused = focusedElsewhere();
    if (focused !== null) hintOpener(openerHints, id, focused);
  }, [openerHints, id, focusedElsewhere]);

  // The store reports an open and a close at the moment they happen, when the element that
  // caused them still has focus; a window opened through the store directly is covered too.
  useEffect(() => {
    let wasOpen = getWindow(store.getSnapshot(), id)?.open === true;
    return store.subscribe(() => {
      const isOpen = getWindow(store.getSnapshot(), id)?.open === true;
      if (isOpen && !wasOpen) {
        const hint = openerHints.get(id);
        openerHints.delete(id);
        opener.current = hint ?? focusedElsewhere();
      } else if (!isOpen && wasOpen) {
        const frame = frames.get(id);
        closedWithFocus.current = frame?.contains(frame.ownerDocument.activeElement) === true;
      }
      wasOpen = isOpen;
    });
  }, [store, id, frames, openerHints, focusedElsewhere]);

  // `undefined` until the window is registered, which is how "open at mount" is told apart
  // from "opened later": the registration comes after the first commit, so the first commit
  // itself is no reference. A StrictMode re-run of the effect sees the same value and does
  // nothing.
  const lastOpen = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const was = lastOpen.current;
    lastOpen.current = registered ? open : undefined;
    if (!registered || was !== true || open) return;
    const target = opener.current;
    const hadFocus = closedWithFocus.current;
    opener.current = null;
    closedWithFocus.current = false;
    if (target === null) return;
    // A microtask, so that it runs after the activation focus of whichever window became
    // active because this one closed: the opener wins over that window.
    queueMicrotask(() => {
      const doc = target.ownerDocument;
      if (!target.isConnected || (target as HTMLButtonElement).disabled === true) return;
      const focused = doc.activeElement;
      const nowhere = focused === null || focused === doc.body || focused === doc.documentElement;
      // Focus somewhere else on the page (typing in another window, say) is not taken away.
      if (nowhere || hadFocus) target.focus();
    });
  }, [registered, open]);

  const lastActive = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const was = lastActive.current;
    lastActive.current = registered ? active : undefined;
    if (!registered || was !== false || !active) return;
    if (presses.has(id)) return;
    const frame = frames.get(id);
    if (frame === undefined || frame.contains(frame.ownerDocument.activeElement)) return;
    frame.focus({ preventScroll: true });
  }, [registered, active, frames, presses, id]);

  return { requestOpener };
}

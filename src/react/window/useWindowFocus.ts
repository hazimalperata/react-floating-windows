import { useCallback, useEffect, useRef } from "react";
import type { ManagerState } from "../../core";
import { findWindow, useManagerContext } from "../context";
import { useStoreSelector } from "../useStoreSelector";

/**
 * Where focus goes when a window is activated, opened or closed. It lives in the window root
 * and not in the frame, because the frame comes and goes with the open state while the root
 * knows what "after mount" means.
 *
 * - A window that becomes active after mount takes focus into its frame, unless focus is
 *   already inside it (a click on one of its fields has focused the field by then).
 * - The element that had focus when the window opened gets it back when the window closes.
 *
 * Returns `noteOpener`, which the code path that requests an open calls while the trigger is
 * still the focused element.
 */
export function useWindowFocus(id: string): { noteOpener: () => void } {
  const { store, frames, openerHints } = useManagerContext("Window.Root");
  const registered = useStoreSelector(
    store,
    useCallback((state: ManagerState) => findWindow(state, id) !== undefined, [id]),
  );
  const open = useStoreSelector(
    store,
    useCallback((state: ManagerState) => findWindow(state, id)?.open === true, [id]),
  );
  const active = useStoreSelector(
    store,
    useCallback(
      (state: ManagerState) => findWindow(state, id)?.open === true && state.activeId === id,
      [id],
    ),
  );

  const opener = useRef<HTMLElement | null>(null);

  const noteOpener = useCallback(() => {
    // The trigger that asked for the open, when there was one: it is the right element even
    // where a click does not focus a button.
    const hint = openerHints.get(id);
    openerHints.delete(id);
    if (opener.current !== null) return;
    if (hint !== undefined) {
      opener.current = hint;
      return;
    }
    const frame = frames.get(id);
    const doc = frame?.ownerDocument ?? document;
    const focused = doc.activeElement as HTMLElement | null;
    // Nothing is focused, or focus is already inside this window: there is nothing to return to.
    if (focused === null || focused === doc.body || focused === doc.documentElement) return;
    if (frame?.contains(focused) === true) return;
    opener.current = focused;
  }, [frames, openerHints, id]);

  // The store reports an open at the moment it happens, when a trigger that was clicked or
  // pressed still has focus. A window that is opened by the store directly (not through a
  // part of this library) is covered here.
  useEffect(() => {
    let wasOpen = findWindow(store.getSnapshot(), id)?.open === true;
    return store.subscribe(() => {
      const isOpen = findWindow(store.getSnapshot(), id)?.open === true;
      if (isOpen && !wasOpen) noteOpener();
      wasOpen = isOpen;
    });
  }, [store, id, noteOpener]);

  // `undefined` until the window is registered, which is how "open at mount" is told apart
  // from "opened later": the registration comes after the first commit, so the first commit
  // itself is no reference. A StrictMode re-run of the effect sees the same value and does
  // nothing.
  const lastOpen = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const was = lastOpen.current;
    lastOpen.current = registered ? open : undefined;
    if (!registered) return;
    if (was === false && open) {
      // The store listener has normally recorded it already; this is the fallback.
      noteOpener();
    } else if (was === true && !open) {
      const target = opener.current;
      opener.current = null;
      if (target === null) return;
      // A microtask, so that it runs after the activation focus of whichever window became
      // active because this one closed: the opener wins over that window.
      queueMicrotask(() => {
        const doc = target.ownerDocument;
        if (!target.isConnected || (target as HTMLButtonElement).disabled === true) return;
        const focused = doc.activeElement;
        const nowhere = focused === null || focused === doc.body || focused === doc.documentElement;
        const inOurFrames = [...frames.values()].some((frame) => frame.contains(focused));
        if (nowhere || inOurFrames) target.focus();
      });
    }
  }, [registered, open, noteOpener, frames]);

  const lastActive = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const was = lastActive.current;
    lastActive.current = registered ? active : undefined;
    if (!registered || was !== false || !active) return;
    const frame = frames.get(id);
    if (frame === undefined || frame.contains(frame.ownerDocument.activeElement)) return;
    frame.focus({ preventScroll: true });
  }, [registered, active, frames, id]);

  return { noteOpener };
}

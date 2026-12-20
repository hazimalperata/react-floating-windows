import { useCallback, useEffect, useRef, type RefObject } from "react";
import { getWindow, type WindowManagerState } from "../../core";
import { hintOpener, noteActivation, useManagerContext, type ActivationCause } from "../context";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStoreSelector } from "../useStoreSelector";

/** The shape of `initialFocus` and `finalFocus` on `Window.Root`. */
export type FocusTarget = boolean | RefObject<HTMLElement | null> | (() => HTMLElement | null);

/** The props the focus rules read, at the moment they apply. */
export type FocusProps = { initialFocus: FocusTarget; finalFocus: FocusTarget };

/** The element a ref or function gives, if it is in the document. `null` for `true` and `false`. */
function resolve(target: FocusTarget): HTMLElement | null {
  if (typeof target === "boolean") return null;
  const element = typeof target === "function" ? target() : target.current;
  return element?.isConnected === true ? element : null;
}

/** Whether focus can go to `element`: in the document and not a disabled control. */
function usable(element: HTMLElement | null): element is HTMLElement {
  return element?.isConnected === true && (element as HTMLButtonElement).disabled !== true;
}

/** What the store said when the window stopped being shown, for the focus move after the render. */
type Leaving = { kind: "close" | "minimize"; hadFocus: boolean };

/**
 * Where focus goes when a window is shown, activated and hidden. It lives in the window root and
 * not in the frame, because the frame comes and goes with the open state while the root knows
 * what "after mount" means. "Shown" is open and not minimized.
 *
 * Into the window ("enter"), when it becomes active:
 * - not after a pointer press inside it: the browser puts focus where the press landed;
 * - not when it became active only because the active window closed or was minimized ("an
 *   inherited activation") while focus was somewhere else on the page: focus stays there. It
 *   does enter when the window that left held focus, or focus was on nothing;
 * - not when focus is already inside it;
 * - not for a window that was there when the manager mounted (the page's own windows); one that
 *   registers later, open and active (rendered open by a button, say), takes focus;
 * - not when `initialFocus` is false, unless the cycle key asked for this window;
 * - to the `initialFocus` element when there is one in the document, else to the frame.
 * A drag or resize that ends on the active window, with focus elsewhere, moves focus to its frame
 * (not to the `initialFocus` element: a text field there would open an on-screen keyboard), and
 * not at all when `initialFocus` is false.
 *
 * Out of the window ("leave"), when it stops being shown, after the windows' own focus moves of
 * that render (so a window that becomes active has taken focus by then), unless `finalFocus` is
 * false. The "return target" is the `finalFocus` element if it is in the document, else the
 * element that had focus when the window opened (its opener), if it is still there.
 * - Close: the return target gets focus if focus is nowhere or was inside the window. It wins
 *   over the window that becomes active, as a dialog's trigger does.
 * - Minimize, only when focus was inside the window: the window that becomes active keeps the
 *   focus it took; if none did, the return target gets it; with none, focus is taken off the
 *   hidden frame, so it is not left on an element nobody can see.
 *
 * Returns `requestOpener`, which the code path that asks for an open calls while the trigger is
 * still the focused element, and `focusAfterGesture`, which a handle calls when its gesture ends.
 */
export function useWindowFocus(
  id: string,
  focusProps: { readonly current: FocusProps },
  /** Whether this root registered the id; a root that found it taken moves no focus. */
  owner: { readonly current: boolean },
): { requestOpener: () => void; focusAfterGesture: () => void } {
  const { store, surface, frames, openerHints, activations, mounted } =
    useManagerContext("Window.Root");
  const registered = useStoreSelector(
    store,
    useCallback((state: WindowManagerState) => getWindow(state, id) !== undefined, [id]),
  );
  const shown = useStoreSelector(
    store,
    useCallback(
      (state: WindowManagerState) => {
        const win = getWindow(state, id);
        return win?.open === true && win.stage !== "minimized";
      },
      [id],
    ),
  );
  const active = useStoreSelector(
    store,
    useCallback(
      (state: WindowManagerState) => getWindow(state, id)?.open === true && state.activeId === id,
      [id],
    ),
  );

  /** "mount": registered in the manager's first commit; "later": registered after it. */
  const arrival = useRef<"mount" | "later">("mount");
  // The manager's own layout effect, which marks it mounted, runs after those of the windows
  // below it; StrictMode's second run sees it unmarked again.
  useIsomorphicLayoutEffect(() => {
    arrival.current = mounted.current ? "later" : "mount";
  }, [mounted, store, id]);

  /** The element to give focus back to: a claim about the current open, set by each open. */
  const opener = useRef<HTMLElement | null>(null);
  const leaving = useRef<Leaving | null>(null);

  /** The focused element, unless it is nothing, or the window's own. `null` otherwise. */
  const focusedElsewhere = useCallback((): HTMLElement | null => {
    const frame = frames.get(id);
    const doc = frame?.ownerDocument ?? surface?.ownerDocument;
    if (doc === undefined) return null;
    const focused = doc.activeElement as HTMLElement | null;
    if (focused === null || focused === doc.body || focused === doc.documentElement) return null;
    return frame?.contains(focused) === true ? null : focused;
  }, [frames, surface, id]);

  const takeOpener = useCallback((): HTMLElement | null => {
    const hint = openerHints.get(id);
    openerHints.delete(id);
    return hint ?? focusedElsewhere();
  }, [openerHints, id, focusedElsewhere]);

  // Called while the trigger still has focus, before the parent of a controlled window has
  // decided. The hint is dropped a task later if no open came of it.
  const requestOpener = useCallback(() => {
    if (openerHints.has(id)) return;
    const focused = focusedElsewhere();
    if (focused !== null) hintOpener(openerHints, id, focused);
  }, [openerHints, id, focusedElsewhere]);

  /**
   * Moves focus into the window, by the enter rule; `cause` is why it became active, and
   * `"gesture"` a drag or resize that ended on it.
   */
  const enter = useCallback(
    (cause: ActivationCause | "gesture" | undefined) => {
      const frame = frames.get(id);
      if (frame === undefined || frame.contains(frame.ownerDocument.activeElement)) return;
      const { initialFocus } = focusProps.current;
      if (initialFocus === false && cause !== "cycle") return;
      const target = cause === "gesture" ? null : resolve(initialFocus);
      (target ?? frame).focus({ preventScroll: true });
    },
    [frames, id, focusProps],
  );

  // The store reports an open, a minimize and a close at the moment they happen, when the
  // element that caused them still has focus; a change made through the store directly is
  // covered too.
  useEffect(() => {
    if (!owner.current) return;
    const read = () => {
      const state = store.getSnapshot();
      const win = getWindow(state, id);
      return {
        open: win?.open === true,
        shown: win?.open === true && win.stage !== "minimized",
        active: state.activeId === id,
        activeId: state.activeId,
      };
    };
    let was = read();
    // A window that arrived open has no closed-to-open change to see: its opener is what has
    // focus now, before it takes focus itself.
    if (was.open && arrival.current === "later" && opener.current === null) {
      opener.current = takeOpener();
    }
    return store.subscribe(() => {
      const now = read();
      if (now.open && !was.open) opener.current = takeOpener();
      if (was.shown && !now.shown) {
        const frame = frames.get(id);
        const doc = frame?.ownerDocument ?? surface?.ownerDocument;
        const focused = doc?.activeElement ?? null;
        const hadFocus = focused !== null && frame?.contains(focused) === true;
        leaving.current = { kind: now.open ? "minimize" : "close", hadFocus };
        // The window that takes over did not ask to be active: it inherits focus only from this
        // window, or when focus is on nothing. Focus anywhere else stays where it is.
        const nowhere =
          focused === null || focused === doc?.body || focused === doc?.documentElement;
        if (was.active && now.activeId !== null && now.activeId !== id && !hadFocus && !nowhere) {
          noteActivation(activations, now.activeId, "inherit");
        }
      } else if (was.open && !now.open) {
        // Closed while minimized: focus left the window when it was minimized.
        opener.current = null;
      } else if (now.shown) {
        // Shown again before the render that would have acted on it.
        leaving.current = null;
      }
      was = now;
    });
  }, [store, id, frames, surface, activations, takeOpener, owner]);

  // `undefined` until the window is registered, which is how the first sight of a window is told
  // apart from a change: the registration comes after the first commit. A StrictMode re-run of
  // the effect sees the value it set and does nothing.
  const lastShown = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const was = lastShown.current;
    lastShown.current = registered ? shown : undefined;
    if (!registered || was !== true || shown) return;
    const leave = leaving.current;
    leaving.current = null;
    const returnTo = opener.current;
    if (leave?.kind !== "minimize") opener.current = null;
    if (leave === null) return;
    // A microtask, so that it runs after the focus move of whichever window became active
    // because this one was hidden.
    queueMicrotask(() => {
      const { finalFocus } = focusProps.current;
      if (finalFocus === false) return;
      const given = resolve(finalFocus);
      const target = usable(given) ? given : usable(returnTo) ? returnTo : null;
      const frame = frames.get(id);
      const doc = frame?.ownerDocument ?? target?.ownerDocument ?? surface?.ownerDocument;
      if (doc === undefined) return;
      const focused = doc.activeElement as HTMLElement | null;
      const nowhere = focused === null || focused === doc.body || focused === doc.documentElement;
      const leftInside = focused !== null && frame?.contains(focused) === true;
      if (leave.kind === "close") {
        // Focus somewhere else on the page (typing in another window, say) is not taken away.
        if (target !== null && (nowhere || leave.hadFocus)) target.focus();
        else if (leftInside && frame?.getAttribute("aria-hidden") === "true") focused.blur();
        return;
      }
      // Minimize: the window that became active has taken focus, unless none did.
      if (!leave.hadFocus || !(nowhere || leftInside)) return;
      if (target !== null) target.focus();
      else if (leftInside && frame?.getAttribute("aria-hidden") === "true") focused.blur();
    });
  }, [registered, shown, frames, surface, id, focusProps]);

  const lastActive = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const was = lastActive.current;
    lastActive.current = registered ? active : undefined;
    if (!owner.current || !registered || !active || was === true) return;
    // First sight: only a window that arrived after the manager mounted takes focus.
    if (was === undefined && arrival.current !== "later") return;
    const cause = activations.get(id);
    if (cause === "press" || cause === "inherit") return;
    enter(cause);
  }, [registered, active, activations, id, enter, owner]);

  const focusAfterGesture = useCallback(() => {
    const snapshot = store.getSnapshot();
    if (snapshot.activeId !== id || getWindow(snapshot, id)?.open !== true) return;
    enter("gesture");
  }, [store, id, enter]);

  return { requestOpener, focusAfterGesture };
}

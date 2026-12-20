import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { WindowManagerState, WindowManagerStore } from "../core";

type Selector<T> = (state: WindowManagerState, previous?: T) => T;

// A plain function on purpose: the memo is private state of the returned getter, which
// the store reads from outside React's render, and the compiler rules are about components.
function createSelection<T>(
  store: WindowManagerStore,
  selector: Selector<T>,
  isEqual: (a: T, b: T) => boolean,
): () => T {
  const memo: { has: boolean; snapshot?: WindowManagerState; selection?: T } = { has: false };
  return () => {
    const snapshot = store.getSnapshot();
    if (memo.has && snapshot === memo.snapshot) return memo.selection as T;
    const next = memo.has ? selector(snapshot, memo.selection) : selector(snapshot);
    if (memo.has && isEqual(memo.selection as T, next)) {
      memo.snapshot = snapshot;
      return memo.selection as T;
    }
    memo.has = true;
    memo.snapshot = snapshot;
    memo.selection = next;
    return next;
  };
}

/**
 * Subscribes to a slice of the store. The selection is memoized per snapshot (the way
 * `useSyncExternalStoreWithSelector` does it) so `getSnapshot` is stable between calls and
 * a component re-renders only when the selected value changes under `isEqual`.
 *
 * The selector also receives the previous selection, so it can keep unchanged parts of a
 * derived structure by identity.
 */
export function useStoreSelector<T>(
  store: WindowManagerStore,
  selector: Selector<T>,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const getSelection = useMemo(
    () => createSelection(store, selector, isEqual),
    [store, selector, isEqual],
  );
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  // The server and the first client render read the same snapshot, so they agree.
  return useSyncExternalStore(subscribe, getSelection, getSelection);
}

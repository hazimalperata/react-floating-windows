import { sameRect } from "./transitions";
import type { Rect } from "./types";

/** A listener that is not a function would only fail later, inside someone else's action. */
function mustBeFunction(listener: unknown, method: string): void {
  if (typeof listener !== "function") throw new TypeError(`${method}() needs a function.`);
}

/** The one global this module reads; typed here because the core knows neither DOM nor Node. */
type Host = { queueMicrotask?: (callback: () => void) => void };

/**
 * Hands an error to the host's uncaught-error reporting without involving the caller: an action
 * that already changed the state must still return normally.
 */
function reportLater(error: unknown): void {
  const { queueMicrotask } = globalThis as Host;
  if (typeof queueMicrotask === "function") {
    queueMicrotask(() => {
      throw error;
    });
  } else {
    // An unhandled rejection reaches the same reporting in hosts without queueMicrotask.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a listener may throw any value, and it is reported as it was thrown
    void Promise.reject(error);
  }
}

/**
 * The store's listeners and the live rectangles they are told about. Listeners may call actions
 * and may throw: every listener of a round is still called, and the first error is reported out
 * of band once the outermost delivery is over. It never reaches the caller of the action, so one
 * faulty subscriber can neither silence the others nor make an action that happened look failed.
 */
export function createEmitter() {
  const listeners = new Set<() => void>();
  const rectListeners = new Map<string, Set<(rect: Rect) => void>>();
  /** The rectangle a DOM layer draws; it equals the committed one except during a gesture. */
  const live = new Map<string, Rect>();
  /** Bumped by every state round, so an older round can tell that a newer one reached everyone. */
  let round = 0;
  let depth = 0;
  let failure: { error: unknown } | null = null;

  function call(run: () => void): void {
    try {
      run();
    } catch (error) {
      failure ??= { error };
    }
  }

  function flush(): void {
    if (failure === null) return;
    const { error } = failure;
    failure = null;
    reportLater(error);
  }

  return {
    live: (id: string) => live.get(id),

    /** Returns whether the live rectangle changed. */
    setLive(id: string, rect: Rect): boolean {
      const current = live.get(id);
      if (current !== undefined && sameRect(current, rect)) return false;
      live.set(id, rect);
      return true;
    },

    dropLive: (id: string) => void live.delete(id),

    subscribe(listener: () => void): () => void {
      mustBeFunction(listener, "subscribe");
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    subscribeRect(id: string, listener: (rect: Rect) => void): () => void {
      mustBeFunction(listener, "subscribeRect");
      const set = rectListeners.get(id) ?? new Set();
      set.add(listener);
      rectListeners.set(id, set);
      return () => {
        set.delete(listener);
        if (set.size === 0 && rectListeners.get(id) === set) rectListeners.delete(id);
      };
    },

    notifyRect(id: string, rect: Rect): void {
      for (const listener of [...(rectListeners.get(id) ?? [])]) {
        // A listener moved the window again: the newer rectangle has reached everyone by now.
        if (live.get(id) !== rect) return;
        if (rectListeners.get(id)?.has(listener) === true) call(() => listener(rect));
      }
    },

    notifyState(): void {
      const mine = ++round;
      for (const listener of [...listeners]) {
        // A listener ran an action, and that round reached every listener still subscribed.
        if (round !== mine) return;
        if (listeners.has(listener)) call(listener);
      }
    },

    /**
     * Runs `delivery` and then reports the first error a listener threw, once the outermost
     * delivery is done; reporting never throws into an action.
     */
    deliver(delivery: () => void): void {
      depth++;
      try {
        delivery();
      } finally {
        depth--;
      }
      if (depth === 0) flush();
    },
  };
}

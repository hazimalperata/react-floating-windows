import { parseLayout, type Layout, type WindowManagerStore } from "../../core";
import { LOG_PREFIX, isDevelopment } from "../isDevelopment";

/** Only these two are used, so a test double or a wrapper needs nothing else. */
export type LayoutStorage = Pick<Storage, "getItem" | "setItem">;

export type PersistOptions = {
  /** The storage key the layout is saved under. */
  key: string;
  /** Default `window.localStorage`, looked up when the root mounts. */
  storage?: LayoutStorage;
  /** Default 1. With a store passed through `manager`, the store's own layout version is used. */
  version?: number;
};

/** What the root's props say, as of its latest commit. */
export type LayoutSyncProps = {
  layout: Layout | undefined;
  /** `layout` as JSON text, computed once per object, to tell a new layout from a new object. */
  layoutText: string | undefined;
  defaultLayout: Layout | undefined;
  onLayoutChange: ((layout: Layout) => void) | undefined;
  persist: PersistOptions | undefined;
};

export type LayoutSync = {
  /** Called every commit, before `attach` and `applyProp`, so they see the latest props. */
  update: (props: LayoutSyncProps) => void;
  /** Reads the saved layout, applies the starting one, and starts watching. Returns the stop. */
  attach: (store: WindowManagerStore) => () => void;
  /**
   * Follows a change of `persist` while attached. Brings the old entry up to date first. Then a
   * new key is read (else `defaultLayout` applies); a new `storage` with the same key is only
   * written to from now on; `persist` turned off leaves the arrangement as it is. Does nothing
   * while key and storage are what was last used.
   */
  retarget: () => void;
  /** Applies a controlled `layout` that differs from the one the store reports. */
  applyProp: () => void;
  /** Looks at the store's layout now, for a change that did not notify anybody. */
  check: () => void;
};

/** Where the layout is saved: a key in a storage (`undefined`: `localStorage`). */
type Target = { key: string; storage: LayoutStorage | undefined };

const targetOf = (persist: PersistOptions | undefined): Target | null =>
  persist === undefined ? null : { key: persist.key, storage: persist.storage };

const sameTarget = (a: Target | null, b: Target | null): boolean =>
  a === null || b === null ? a === b : a.key === b.key && a.storage === b.storage;

/**
 * Stores some root has attached to. `defaultLayout` is where a store starts, so only its first
 * attachment applies it: a store passed through `manager` keeps what it holds when the root that
 * shows it mounts again (a route change, say). A saved or controlled layout applies every time.
 */
const started = new WeakSet<WindowManagerStore>();

/**
 * Keeps the store's layout, the `onLayoutChange` callback and the storage in step. Plain closure
 * state rather than React state: nothing here may cause a render, and every read and write
 * happens in an effect or a store listener.
 */
export function createLayoutSync(): LayoutSync {
  let latest: LayoutSyncProps = {
    layout: undefined,
    layoutText: undefined,
    defaultLayout: undefined,
    onLayoutChange: undefined,
    persist: undefined,
  };
  let store: WindowManagerStore | null = null;
  /** The entry the layout is read from and written to; set by `attach`, moved by `retarget`. */
  let target: Target | null = null;
  /**
   * The text of the layout last seen, so a change is told by content, not by notification. It is
   * also what the target holds as far as this manager knows: what it read there or wrote there.
   */
  let lastText = "";
  /** The text the parent already has: the last one reported, or the controlled prop applied. */
  let parentText = "";
  /** The controlled layout last looked at, so a parent's re-render does not revert a drag. */
  let lastPropText: string | undefined;
  /** `undefined`: not looked up yet. `null`: unreachable. */
  let defaultStorage: LayoutStorage | null | undefined;
  let warned = false;
  let versionWarned = false;
  let scheduled = false;
  /** Counts attachments, so that a release can tell whether it was overtaken by a new one. */
  let generation = 0;
  /** Between the effect's cleanup and its release: nothing is checked, nothing is written. */
  let leaving = false;

  // A storage that throws is a user's setting (private mode, a sandboxed frame, a full quota),
  // not a fault of the page, so it is never an error, and only a developer hears of it.
  const warn = (error: unknown) => {
    if (warned || !isDevelopment()) return;
    warned = true;
    console.warn(`${LOG_PREFIX} the layout storage could not be used.`, error);
  };

  const storageOf = (where: Target): LayoutStorage | null => {
    if (where.storage !== undefined) return where.storage;
    if (defaultStorage === undefined) {
      try {
        defaultStorage = window.localStorage;
      } catch (error) {
        defaultStorage = null;
        warn(error);
      }
    }
    return defaultStorage;
  };

  const read = (where: Target | null, version: number): Layout | null => {
    if (where === null) return null;
    let raw: unknown;
    try {
      raw = storageOf(where)?.getItem(where.key);
    } catch (error) {
      warn(error);
      return null;
    }
    if (typeof raw !== "string") return null;
    try {
      return parseLayout(JSON.parse(raw), version);
    } catch {
      // Not JSON: nothing was saved as far as this manager is concerned.
      return null;
    }
  };

  const write = (text: string) => {
    if (target === null) return;
    try {
      storageOf(target)?.setItem(target.key, text);
    } catch (error) {
      warn(error);
    }
  };

  /** Saves what changed, and tells the parent unless it already has exactly that. */
  const commit = (layout: Layout) => {
    const text = JSON.stringify(layout);
    if (text !== lastText) {
      lastText = text;
      write(text);
    }
    // Apart from the storage: the parent may hold something else than what was last seen (a
    // controlled layout the store adjusted as it took it).
    if (text === parentText) return;
    parentText = text;
    latest.onLayoutChange?.(layout);
  };

  const check = () => {
    const current = store;
    if (current === null || leaving) return;
    // A gesture does not commit anything; its end is a change of its own.
    if (current.getSnapshot().gesture !== null) return;
    commit(current.getLayout());
  };

  // Looked at once the current task's synchronous work is done, not at each notification:
  // StrictMode unmounts and mounts every effect again to test it, and windows leave and come
  // back in between. What settles is the change; what passes through is not.
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      check();
    });
  };

  /** A layout as the store would report it, so that key order and defaults cannot make two equal layouts differ. */
  const canonical = (layout: Layout, version: number): string =>
    JSON.stringify(parseLayout(layout, version) ?? layout);

  return {
    update(props) {
      latest = props;
    },
    attach(next) {
      const version = next.getOptions().layoutVersion;
      if (
        !versionWarned &&
        isDevelopment() &&
        latest.persist?.version !== undefined &&
        latest.persist.version !== version
      ) {
        versionWarned = true;
        console.warn(
          `${LOG_PREFIX} persist.version (${latest.persist.version}) is ignored: the manager passed in uses layout version ${version}.`,
        );
      }
      target = targetOf(latest.persist);
      // A controlled layout is not combined with a saved one: it wins outright.
      const saved = latest.layout === undefined ? read(target, version) : null;
      const fresh = !started.has(next);
      started.add(next);
      const start = latest.layout ?? saved ?? (fresh ? latest.defaultLayout : undefined);
      if (start !== undefined) next.setLayout(start);
      store = next;
      leaving = false;
      const mine = ++generation;
      lastText = JSON.stringify(next.getLayout());
      lastPropText = latest.layoutText;
      // The parent holds its own layout. If the store took it differently (a rectangle fitted
      // into the surface, say), that difference is the first change to report.
      parentText = latest.layout === undefined ? lastText : canonical(latest.layout, version);
      if (parentText !== lastText) schedule();

      const unsubscribe = next.subscribe(schedule);

      return () => {
        unsubscribe();
        // Not yet let go: StrictMode's simulated unmount attaches again in the same task and
        // must neither write nor report. A real unmount lets go two microtasks later, after the
        // windows' own cleanups (which forget their ids in the first) have run; what is then
        // left of the layout is written and reported once, with the focus it had before the
        // windows left.
        leaving = true;
        const before = next.getLayout().activeId;
        queueMicrotask(() =>
          queueMicrotask(() => {
            if (generation !== mine) return;
            leaving = false;
            try {
              const layout = next.getLayout();
              if (
                layout.activeId === null &&
                before !== null &&
                layout.windows[before] !== undefined
              ) {
                layout.activeId = before;
              }
              commit(layout);
            } finally {
              // Also when the consumer's callback throws.
              store = null;
            }
          }),
        );
      };
    },
    retarget() {
      const current = store;
      const next = targetOf(latest.persist);
      if (current === null || leaving || sameTarget(target, next)) return;
      // The old entry first: a change of this task is written a microtask later, and by then
      // the writes go to the new entry. What it holds must be the arrangement of the switch.
      const text = JSON.stringify(current.getLayout());
      if (text !== lastText) {
        write(text);
        lastText = text;
      }
      const keyChanged = target?.key !== next?.key;
      target = next;
      // Saving turned off: the arrangement on screen stays as it is.
      if (next === null) return;
      // The same key in a new storage object (often an inline object, new on every render):
      // the next write goes there, and nothing is read. A storage that really holds another
      // arrangement is read when the key changes or the root mounts again.
      if (!keyChanged) return;
      // A controlled layout still wins: nothing is read, and the next change is written here.
      if (latest.layout !== undefined) return;
      const start = read(target, current.getOptions().layoutVersion) ?? latest.defaultLayout;
      // Nothing saved and no default: the arrangement stays, and is written at its next change.
      if (start === undefined) return;
      current.setLayout(start);
      // What the new entry holds, or nothing worth writing yet (a default is not a change).
      lastText = JSON.stringify(current.getLayout());
      // The parent hears of the switch, if it changed what it last had.
      schedule();
    },
    applyProp() {
      const current = store;
      const { layout, layoutText } = latest;
      if (current === null || layoutText === lastPropText) return;
      lastPropText = layoutText;
      if (layout === undefined) return;
      const version = current.getOptions().layoutVersion;
      // The parent has this one now: whatever the store makes of it differently comes back as a
      // change, and exactly this does not.
      parentText = canonical(layout, version);
      if (parentText === JSON.stringify(current.getLayout())) return;
      current.setLayout(layout);
      // The store stays quiet when it only remembers entries of windows that are not mounted, or
      // when its adjusted result is what it held already; the storage and the parent still have
      // to hear of it.
      schedule();
    },
    check,
  };
}

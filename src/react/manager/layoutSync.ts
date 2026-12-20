import { parseLayout, type Layout, type WindowManagerStore } from "../../core";
import { isDevelopment } from "../isDevelopment";

/** Only these two are used, so a test double or a wrapper needs nothing else. */
export type LayoutStorage = Pick<Storage, "getItem" | "setItem">;

export type PersistOptions = {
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
  /** Applies a controlled `layout` that differs from the one the store reports. */
  applyProp: () => void;
  /** Looks at the store's layout now, for a change that did not notify anybody. */
  check: () => void;
};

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
  /** The text of the layout last seen, so a change is told by content, not by notification. */
  let lastText = "";
  /** The controlled layout last looked at, so a parent's re-render does not revert a drag. */
  let lastPropText: string | undefined;
  /** True while the controlled layout is being applied: that change is not reported. */
  let applying = false;
  /** `undefined`: not looked up yet. `null`: unreachable. */
  let defaultStorage: LayoutStorage | null | undefined;
  let warned = false;
  let scheduled = false;

  // A storage that throws is a user's setting (private mode, a sandboxed frame, a full quota),
  // not a fault of the page, so it is never an error, and only a developer hears of it.
  const warn = (error: unknown) => {
    if (warned || !isDevelopment()) return;
    warned = true;
    console.warn("react-window-modals: the layout storage could not be used.", error);
  };

  const storageOf = (): LayoutStorage | null => {
    const custom = latest.persist?.storage;
    if (custom !== undefined) return custom;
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

  const read = (version: number): Layout | null => {
    const persist = latest.persist;
    if (persist === undefined) return null;
    let raw: unknown;
    try {
      raw = storageOf()?.getItem(persist.key);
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
    const persist = latest.persist;
    if (persist === undefined) return;
    try {
      storageOf()?.setItem(persist.key, text);
    } catch (error) {
      warn(error);
    }
  };

  const check = () => {
    const current = store;
    if (current === null) return;
    // A gesture does not commit anything; its end is a change of its own.
    if (current.getSnapshot().gesture !== null) return;
    const layout = current.getLayout();
    const text = JSON.stringify(layout);
    if (text === lastText) return;
    lastText = text;
    write(text);
    if (!applying) latest.onLayoutChange?.(layout);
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

  return {
    update(props) {
      latest = props;
    },
    attach(next) {
      const version = next.getOptions().layoutVersion;
      if (
        isDevelopment() &&
        latest.persist?.version !== undefined &&
        latest.persist.version !== version
      ) {
        console.warn(
          `react-window-modals: persist.version (${latest.persist.version}) is ignored: the manager passed in uses layout version ${version}.`,
        );
      }
      // A controlled layout is not combined with a saved one: it wins outright.
      const saved = latest.layout === undefined ? read(version) : null;
      const start = latest.layout ?? saved ?? latest.defaultLayout;
      if (start !== undefined) next.setLayout(start);
      store = next;
      lastText = JSON.stringify(next.getLayout());
      lastPropText = latest.layoutText;
      const unsubscribe = next.subscribe(schedule);
      return () => {
        unsubscribe();
        store = null;
      };
    },
    applyProp() {
      const current = store;
      const { layout, layoutText } = latest;
      if (current === null || layoutText === lastPropText) return;
      lastPropText = layoutText;
      if (layout === undefined || layoutText === JSON.stringify(current.getLayout())) return;
      applying = true;
      try {
        current.setLayout(layout);
        // Inside the flag: the change is the prop's own and is saved but not reported.
        check();
      } finally {
        applying = false;
      }
    },
    check,
  };
}

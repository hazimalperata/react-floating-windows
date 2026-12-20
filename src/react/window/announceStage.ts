import { getWindow, type WindowManagerStore } from "../../core";
import type { Labels } from "../labels";

/** What a button or key asked for: a snap that lands in a zone says which one. */
export type StageAction = "maximize" | "minimize" | "snap";

/**
 * Runs a stage action that a button or a key asked for, and announces the change it made, if
 * any: a screen reader user does not see the window change size. A pointer gesture and a double
 * click are not announced; the person doing them sees what happened.
 */
export function runAndAnnounce(
  store: WindowManagerStore,
  labels: Labels,
  announce: (message: string) => void,
  id: string,
  action: StageAction,
  run: () => void,
): void {
  const before = getWindow(store.getSnapshot(), id);
  run();
  const after = getWindow(store.getSnapshot(), id);
  if (before === undefined || after === undefined) return;
  if (before.stage === after.stage && before.zone === after.zone) return;
  if (after.stage === "minimized") announce(labels.minimized);
  else if (after.stage === "maximized") announce(labels.maximized);
  else if (action === "snap" && after.zone !== null) announce(labels.snapped(after.zone));
  // Out of maximized (back to normal or to the zone it came from), or out of a zone.
  else announce(labels.restored);
}

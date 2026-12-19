import type { ManagerState, Stage, WindowManager } from "../core";
import { useManagerContext } from "./context";
import { useStoreSelector } from "./useStoreSelector";

export type WindowInfo = {
  id: string;
  title: string | undefined;
  isOpen: boolean;
  isActive: boolean;
  stage: Stage;
};

export function useWindowManager(): WindowManager {
  return useManagerContext("useWindowManager()").store;
}

function sameElements(a: readonly WindowInfo[], b: readonly WindowInfo[]): boolean {
  return a.length === b.length && b.every((info, i) => info === a[i]);
}

function selectWindows(
  state: ManagerState,
  previous?: readonly WindowInfo[],
): readonly WindowInfo[] {
  const before = new Map(previous?.map((info) => [info.id, info]));
  const next = state.ids.map((id): WindowInfo => {
    const win = state.windows[id];
    const info: WindowInfo = {
      id,
      title: win?.title,
      isOpen: win?.open ?? false,
      isActive: state.activeId === id,
      stage: win?.stage ?? "normal",
    };
    const old = before.get(id);
    const same =
      old !== undefined &&
      old.title === info.title &&
      old.isOpen === info.isOpen &&
      old.isActive === info.isActive &&
      old.stage === info.stage;
    return same ? old : info;
  });
  // Keeping the array itself makes `useWindows()` a stable value while nothing changed.
  return previous !== undefined && sameElements(previous, next) ? previous : next;
}

/** Every registered window, in registration order. */
export function useWindows(): readonly WindowInfo[] {
  const store = useWindowManager();
  return useStoreSelector(store, selectWindows);
}

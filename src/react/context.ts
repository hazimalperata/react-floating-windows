import { createContext, useContext } from "react";
import type { WindowManager } from "../core";
import type { Labels } from "./labels";

export type ManagerContextValue = {
  store: WindowManager;
  labels: Labels;
  cycleKey: string | false;
  /** State: set when the surface mounts, so parts re-render when it appears. */
  surface: HTMLElement | null;
  /**
   * Registers or clears the surface. Throws in development when a second surface registers;
   * in production the second one is ignored. Returns whether the element was accepted.
   */
  setSurface: (element: HTMLElement | null) => boolean;
  /** Frame elements by window id, for focusing. */
  frames: Map<string, HTMLElement>;
  /** A no-op until the live region exists. */
  announce: (message: string) => void;
};

export const ManagerContext = createContext<ManagerContextValue | null>(null);

export function useManagerContext(part: string): ManagerContextValue {
  const value = useContext(ManagerContext);
  if (value === null) throw new Error(`${part} must be used inside <WindowManager.Root>`);
  return value;
}

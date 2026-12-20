import { createContext, useContext, type RefObject } from "react";
import type { Rect } from "react-floating-windows";
import type { ShapeField } from "../physics/field";

export type MatContextValue = {
  matRef: RefObject<HTMLElement | null>;
  field: ShapeField | null;
  /** After a throw comes to rest against an edge, snap the window into that zone (the game mat). */
  settleSnap: boolean;
  /** Called on the first press inside the mat (the hero cue uses it). */
  onFirstInteraction?: () => void;
  onSettle?: (id: string, rect: Rect) => void;
};

export const MatContext = createContext<MatContextValue | null>(null);

export function useMat(): MatContextValue {
  const value = useContext(MatContext);
  if (value === null) throw new Error("ToyWindow needs a Mat");
  return value;
}

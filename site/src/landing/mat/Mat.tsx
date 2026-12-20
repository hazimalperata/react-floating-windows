import { useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  WindowManager,
  useWindowManager,
  type Layout,
  type SnapOptions,
} from "react-floating-windows";
import { createShapeField, type ShapeField } from "../physics/field";
import { MatContext } from "./MatContext";
import { ToyWindow } from "./ToyWindow";
import type { Rect } from "react-floating-windows";
import type { WinSpec } from "./types";
import { useIsPhone } from "../ui/hooks";

/** The mounted flag never changes after hydration, so there is nothing to subscribe to. */
const subscribeNever = () => () => {};

export type MatProps = {
  /** Names the mat for assistive technology. */
  label: string;
  /** Floor colour of the mat. */
  floor: "yellow" | "blue" | "red" | "paper" | "skin";
  size?: "hero" | "std" | "short";
  windows: WinSpec[];
  snap?: Partial<SnapOptions>;
  persistKey?: string;
  onLayoutChange?: (layout: Layout) => void;
  /** Shapes, targets or any decoration that lives on the floor, under the windows. */
  floorChildren?: ReactNode;
  /** Rendered next to the mat, inside the manager, so it can use the manager's hooks. */
  tools?: ReactNode;
  /** Rendered after the mat wrapper, still inside the manager (a sibling in the page layout). */
  aside?: ReactNode;
  withField?: boolean;
  settleSnap?: boolean;
  onFirstInteraction?: () => void;
  onSettle?: (id: string, rect: Rect) => void;
  className?: string;
  dataAttrs?: Record<string, string | undefined>;
  fieldRef?: { current: ShapeField | null };
};

/** Puts every window of a list back where it started, open and restored. */
export function MatReset({
  windows,
  label = "Put the windows back",
  onReset,
}: {
  windows: WinSpec[];
  label?: string;
  onReset?: () => void;
}) {
  const store = useWindowManager();
  const phone = useIsPhone();
  const reset = () => {
    onReset?.();
    for (const spec of windows) {
      const place = phone && spec.phone ? spec.phone : spec.place;
      if (phone && spec.phone === false) continue;
      store.open(spec.id);
      store.restore(spec.id);
      store.setRect(spec.id, { x: place.x, y: place.y, width: place.w, height: place.h });
    }
  };
  return (
    <button type="button" className="chunky-button chunky-button--small" onClick={reset}>
      {label}
    </button>
  );
}

/** A play mat: a library `Boundary` with a coloured floor, its snap preview and its windows. */
export function Mat(props: MatProps) {
  const phone = useIsPhone();
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const matRef = useRef<HTMLElement | null>(null);
  const field = useMemo(() => (props.withField ? createShapeField() : null), [props.withField]);
  if (props.fieldRef) props.fieldRef.current = field;
  const context = useMemo(
    () => ({
      matRef,
      field,
      settleSnap: props.settleSnap ?? false,
      onFirstInteraction: props.onFirstInteraction,
      onSettle: props.onSettle,
    }),
    [field, props.settleSnap, props.onFirstInteraction, props.onSettle],
  );
  const windows = props.windows.filter((spec) => !(phone && spec.phone === false));

  return (
    <WindowManager.Root
      snap={props.snap}
      keepInBounds="full"
      persist={props.persistKey ? { key: props.persistKey } : undefined}
      onLayoutChange={props.onLayoutChange}
    >
      <MatContext value={context}>
        <div className={`mat-wrap ${props.className ?? ""}`}>
          <WindowManager.Boundary
            ref={matRef}
            className={`mat mat--${props.size ?? "std"}`}
            data-floor={props.floor}
            role="group"
            aria-label={props.label}
            {...props.dataAttrs}
          >
            {props.floorChildren}
            <WindowManager.SnapPreview className="snap-preview" />
          </WindowManager.Boundary>
          {props.tools}
        </div>
        {props.aside}
        {/* A window reads its first place once, when it registers, and the server cannot know the
            screen. So the windows mount after hydration, when `phone` is the real answer; one that
            registered with the desktop place would stay there on a phone, piled on its neighbours. */}
        {mounted ? windows.map((spec) => <ToyWindow key={spec.id} spec={spec} />) : null}
      </MatContext>
    </WindowManager.Root>
  );
}

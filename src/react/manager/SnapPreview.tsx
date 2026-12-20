import { forwardRef, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";
import { type DropTarget, type Rect, type WindowManagerState } from "../../core";
import { landingRect } from "../../core/transitions";
import { useManagerContext } from "../context";
import { useRenderElement, type PartProps } from "../render";
import { useStoreSelector } from "../useStoreSelector";

export type SnapPreviewState = { zone: DropTarget };
export type SnapPreviewProps = PartProps<SnapPreviewState>;

type Selection = { zone: DropTarget; rect: Rect; z: number } | null;

/**
 * Frames sit on the even stacking values (2, 4, ...), so the odd one under the dragged window's
 * is free: above every window below it in the order, below the dragged one.
 */
function previewZ(frameZ: number): number {
  return frameZ * 2 - 1;
}

function select(state: WindowManagerState): Selection {
  const gesture = state.gesture;
  if (gesture === null || gesture.dropTarget === null) return null;
  const at = state.order.indexOf(gesture.id);
  if (at < 0) return null;
  const { dropTarget: zone } = gesture;
  // The landing rectangle, not the zone's: a window that enters a zone can reset a line first.
  const rect =
    zone === "maximize"
      ? { x: 0, y: 0, width: state.bounds.width, height: state.bounds.height }
      : landingRect(state, gesture.id, zone);
  return { zone, rect, z: previewZ(at + 1) };
}

// `rect` is a new object on every call; what matters is that a drop target that stays the same
// costs no render.
function same(a: Selection, b: Selection): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.zone === b.zone &&
    a.z === b.z &&
    a.rect.x === b.rect.x &&
    a.rect.y === b.rect.y &&
    a.rect.width === b.rect.width &&
    a.rect.height === b.rect.height
  );
}

function PreviewBody({
  props,
  forwardedRef,
  selection,
}: {
  props: SnapPreviewProps;
  forwardedRef: Ref<HTMLElement>;
  selection: NonNullable<Selection>;
}) {
  const { zone, rect, z } = selection;
  // One element whose box changes with the zone, so a consumer's transition on these properties
  // animates between zones; the library fixes where it is, never how it moves.
  const lockedStyle: CSSProperties = {
    position: "absolute",
    left: rect.x,
    top: rect.y,
    width: rect.width,
    height: rect.height,
    pointerEvents: "none",
    zIndex: z,
  };
  return useRenderElement(
    "div",
    { ...props, ref: forwardedRef },
    { zone },
    {
      props: { "aria-hidden": "true" },
      dataAttributes: { "data-zone": zone },
      lockedStyle,
    },
  );
}

/**
 * Shows where the dragged window would land if it were released now. It renders into the
 * manager's surface wherever it is placed, and nothing while there is no drop target. It is
 * drawn above every window except the dragged one, and below a window that is always on top
 * of the dragged one.
 */
export const SnapPreview = forwardRef<HTMLElement, SnapPreviewProps>(
  function SnapPreview(props, ref) {
    const { store, surface } = useManagerContext("WindowManager.SnapPreview");
    const selection = useStoreSelector(store, select, same);
    if (surface === null || selection === null) return null;
    return createPortal(
      <PreviewBody props={props} forwardedRef={ref} selection={selection} />,
      surface,
    );
  },
);

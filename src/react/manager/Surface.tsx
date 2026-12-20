import { forwardRef, useRef, useSyncExternalStore, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";
import { useManagerContext } from "../context";
import { useRenderElement, type PartProps } from "../render";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { useStoreSelector } from "../useStoreSelector";

export type SurfaceState = { dragging: boolean; resizing: boolean };
export type SurfaceProps = PartProps<SurfaceState>;

const selectDragging = (state: { gesture: { kind: string } | null }) =>
  state.gesture?.kind === "move";
const selectResizing = (state: { gesture: { kind: string } | null }) =>
  state.gesture?.kind === "resize";

type Kind = "boundary" | "viewport";

function useSurface(part: string, kind: Kind, props: SurfaceProps, forwardedRef: Ref<HTMLElement>) {
  const { store, setSurface } = useManagerContext(part);
  const element = useRef<HTMLElement | null>(null);
  const dragging = useStoreSelector(store, selectDragging);
  const resizing = useStoreSelector(store, selectResizing);

  useIsomorphicLayoutEffect(() => {
    const node = element.current;
    if (node === null || !setSurface(node)) return;
    // A surface that is hidden or empty reports 0 x 0, which the store ignores; the observer
    // reports again when it is shown, and windows are placed then.
    const measure = () => store.setBounds({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const visualViewport = kind === "viewport" ? window.visualViewport : null;
    visualViewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      visualViewport?.removeEventListener("resize", measure);
      setSurface(null);
    };
  }, [store, setSurface, kind]);

  const style: CSSProperties =
    kind === "boundary"
      ? // `clip` makes no scroll container, so focus moving into a part of a window that is outside
        // the boundary cannot scroll it. Like the other defaults, the user's `style` replaces it.
        { position: "relative", isolation: "isolate", overflow: "clip" }
      : { position: "fixed", inset: 0, isolation: "isolate", pointerEvents: "none" };

  return useRenderElement(
    "div",
    { ...props, ref: forwardedRef },
    { dragging, resizing },
    {
      ref: element,
      props: { style },
      dataAttributes: {
        "data-window-surface": true,
        "data-dragging": dragging,
        "data-resizing": resizing,
      },
    },
  );
}

/** A positioned element inside the page that windows are kept within. */
export const Boundary = forwardRef<HTMLElement, SurfaceProps>(function Boundary(props, ref) {
  return useSurface("WindowManager.Boundary", "boundary", props, ref);
});

// The server and the hydration pass use the server snapshot (no container); only after
// that does React call the client snapshot. So `document.body` is read neither on the
// server nor during hydration, and the portal appears right after, as if it had mounted.
const subscribeNothing = () => () => undefined;
const readBody = () => document.body;
const readNothing = () => null;

function ViewportSurface(props: SurfaceProps & { forwardedRef: Ref<HTMLElement> }) {
  const { forwardedRef, ...rest } = props;
  return useSurface("WindowManager.Viewport", "viewport", rest, forwardedRef);
}

/** The whole viewport, rendered into `document.body` once mounted. */
export const Viewport = forwardRef<HTMLElement, SurfaceProps>(function Viewport(props, ref) {
  // Outside a root this must fail on the server as well, not render nothing silently.
  useManagerContext("WindowManager.Viewport");
  const container = useSyncExternalStore(subscribeNothing, readBody, readNothing);
  if (container === null) return null;
  return createPortal(<ViewportSurface {...props} forwardedRef={ref} />, container);
});

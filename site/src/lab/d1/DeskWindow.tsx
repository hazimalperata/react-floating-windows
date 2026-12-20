import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Window, useWindowManager, type ResizeDirection } from "react-floating-windows";
import { CONTROL_PATHS, ControlIcon } from "./Icons";
import { exitThen, isBooting, placeOrigin, registerInner } from "./fx";
import { section, type Rect, type SectionId } from "./sections";

const DIRECTIONS: ResizeDirection[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

type Props = {
  id: SectionId;
  phone: boolean;
  /** Starting rectangle on a desktop desk, computed from the desk's size. */
  rect?: Rect;
  children: ReactNode;
  /** Rendered inside the frame but outside the clipped body (the coach mark). */
  extra?: ReactNode;
};

/**
 * A section as a window: the library's parts, wearing the page's look. The frame is positioned by
 * the library; the motion runs on the wrapper inside it.
 */
export function DeskWindow({ id, phone, rect, children, extra }: Props) {
  const spec = section(id);
  return (
    <Window.Root
      id={id}
      title={spec.title}
      defaultOpen={phone ? id === "welcome" : spec.open}
      defaultPosition={phone ? { x: 0, y: 0 } : rect ? { x: rect.x, y: rect.y } : { x: spec.x, y: spec.y }}
      defaultSize={
        phone
          ? { width: "100%", height: "100%" }
          : { width: rect?.width ?? spec.width, height: rect?.height ?? spec.height }
      }
      minSize={{ width: Math.min(spec.minWidth, 300), height: spec.minHeight }}
      draggable={!phone}
      resizable={!phone}
      keepMounted={id === "welcome"}
    >
      <Window.Frame className="win">
        <Chrome id={id} bootDelay={phone ? 0 : spec.delay}>
          {children}
        </Chrome>
        {phone
          ? null
          : DIRECTIONS.map((direction) => (
              <Window.ResizeHandle key={direction} direction={direction} />
            ))}
        {extra}
      </Window.Frame>
    </Window.Root>
  );
}

function Chrome({
  id,
  bootDelay,
  children,
}: {
  id: SectionId;
  bootDelay: number;
  children: ReactNode;
}) {
  const store = useWindowManager();
  const spec = section(id);
  const inner = useRef<HTMLDivElement>(null);
  const [booting] = useState(isBooting);

  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    registerInner(id, element);
    placeOrigin(store, id);
    return () => registerInner(id, null);
  }, [id, store]);

  // The boot stagger applies to the first appearance only.
  useEffect(() => {
    const element = inner.current;
    if (!element) return;
    const timer = window.setTimeout(() => element.removeAttribute("data-boot"), 900);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      ref={inner}
      className="win-inner"
      data-boot={booting ? "" : undefined}
      style={{ ["--d" as string]: `${bootDelay}ms` }}
    >
      <div className="win-face">
        <Window.TitleBar className="bar">
          <Window.Title className="bar-title">{spec.title}</Window.Title>
          <Window.Minimize
            className="bar-btn bar-min"
            onClickCapture={(event) => {
              event.stopPropagation();
              exitThen(store, id, "minimize");
            }}
          >
            <ControlIcon path={CONTROL_PATHS.minimize} />
          </Window.Minimize>
          <Window.Maximize className="bar-btn bar-max">
            <ControlIcon path={CONTROL_PATHS.maximize} />
          </Window.Maximize>
          <Window.Close
            className="bar-btn bar-close"
            onClickCapture={(event) => {
              event.stopPropagation();
              exitThen(store, id, "close");
            }}
          >
            <ControlIcon path={CONTROL_PATHS.close} />
          </Window.Close>
        </Window.TitleBar>
        <div className="win-body">{children}</div>
      </div>
    </div>
  );
}

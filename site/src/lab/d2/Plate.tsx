import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Window, useWindow, useWindowManager, type ResizeDirection } from "react-floating-windows";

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

const pad = (value: number) => String(Math.max(0, Math.round(value))).padStart(4, "0");

/**
 * The dimension lines of one window. They are children of the frame, so their geometry rides
 * the frame's own transform and size; only the numbers are written here, straight into the text
 * nodes from the store's rectangle listener (the same one the frame uses): no render per frame.
 */
function Dims() {
  const store = useWindowManager();
  const { id } = useWindow();
  const width = useRef<HTMLSpanElement>(null);
  const height = useRef<HTMLSpanElement>(null);
  const coord = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const write = (rect: { x: number; y: number; width: number; height: number }) => {
      if (width.current) width.current.textContent = `W ${Math.round(rect.width)}`;
      if (height.current) height.current.textContent = `H ${Math.round(rect.height)}`;
      if (coord.current) coord.current.textContent = `x ${pad(rect.x)} · y ${pad(rect.y)}`;
    };
    const rect = store.getRect(id);
    if (rect) write(rect);
    return store.subscribeRect(id, write);
  }, [store, id]);

  return (
    <>
      <span className="coord" ref={coord} aria-hidden="true" />
      <span className="dim dim--w" aria-hidden="true">
        <i />
        <i />
        <span className="dim__label" ref={width} />
      </span>
      <span className="dim dim--h" aria-hidden="true">
        <i />
        <i />
        <span className="dim__label" ref={height} />
      </span>
    </>
  );
}

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export type PlateProps = {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  /** Draw the live dimension lines (default true). */
  dims?: boolean;
  /** Index for the staggered placing animation. */
  order?: number;
  className?: string;
  barClassName?: string;
  titleClassName?: string;
  bodyClassName?: string;
  /** Rendered inside the frame, after the body (cues, leader markers). */
  extra?: ReactNode;
  children?: ReactNode;
};

export function Plate({
  id,
  title,
  x,
  y,
  w,
  h,
  minW = 200,
  minH = 120,
  dims = true,
  order = 0,
  className = "plate",
  barClassName = "plate__bar",
  titleClassName = "plate__title",
  bodyClassName = "plate__body",
  extra,
  children,
}: PlateProps) {
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen
      defaultPosition={{ x, y }}
      defaultSize={{ width: w, height: h }}
      minSize={{ width: minW, height: minH }}
    >
      <Window.Frame className={className} style={{ ["--i" as string]: order }}>
        <Window.TitleBar className={barClassName}>
          <Window.Title className={titleClassName}>{title}</Window.Title>
          <Window.Minimize className="sq">
            <Glyph d="M1 8h8" />
          </Window.Minimize>
          <Window.Maximize className="sq">
            <Glyph d="M1.5 1.5h7v7h-7z" />
          </Window.Maximize>
          <Window.Close className="sq">
            <Glyph d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
          </Window.Close>
        </Window.TitleBar>
        <div className={bodyClassName}>{children}</div>
        {dims ? <Dims /> : null}
        {extra}
        {DIRECTIONS.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

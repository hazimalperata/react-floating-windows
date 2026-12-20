import type { ComponentProps, ReactNode } from "react";
import { Window, type ResizeDirection } from "react-floating-windows";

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

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

export type PosterWindowProps = {
  id: string;
  title: string;
  x: number | `${number}%` | "center";
  y: number | `${number}%` | "center";
  w: number | `${number}%`;
  h: number | `${number}%`;
  minW?: number;
  minH?: number;
  defaultOpen?: boolean;
  /** A copy of the next field's giant line: the window becomes a mask onto that field. */
  plate?: ReactNode;
  plateBg?: string;
  plateFg?: string;
  /** Extra class on the frame. */
  className?: string;
  /** Body without padding (code, previews). */
  fill?: boolean;
  /** Extra props for the frame (key handlers, data attributes). */
  frameProps?: Omit<ComponentProps<typeof Window.Frame>, "className" | "children">;
  children?: ReactNode;
};

/**
 * One window of the poster: the library's parts, dressed in flat colour. With a `plate` the
 * body carries a layer in the neighbouring field's colour and type, kept registered to the page
 * by the frame's own `--window-x` and `--window-y`, so the window reads as a hole onto that field.
 */
export function PosterWindow({
  id,
  title,
  x,
  y,
  w,
  h,
  minW = 200,
  minH = 120,
  defaultOpen = true,
  plate,
  plateBg,
  plateFg,
  className,
  fill,
  frameProps,
  children,
}: PosterWindowProps) {
  const style =
    plate !== undefined
      ? ({ "--plate-bg": plateBg, "--plate-fg": plateFg } as React.CSSProperties)
      : undefined;
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen={defaultOpen}
      defaultPosition={{ x, y }}
      defaultSize={{ width: w, height: h }}
      minSize={{ width: minW, height: minH }}
    >
      <Window.Frame className={className ? `pw ${className}` : "pw"} style={style} {...frameProps}>
        <div className="pw__inner">
          {plate !== undefined ? (
            <div className="pw__mask" aria-hidden="true">
              <div className="pw__plate">{plate}</div>
            </div>
          ) : null}
          <Window.TitleBar className="pw__bar">
            <Window.Title className="pw__title">{title}</Window.Title>
            <Window.Minimize className="pw__btn pw__btn--min">
              <Icon path="M2 9h8" />
            </Window.Minimize>
            <Window.Maximize className="pw__btn">
              <Icon path="M2.5 2.5h7v7h-7z" />
            </Window.Maximize>
            <Window.Close className="pw__btn">
              <Icon path="M2.5 2.5l7 7M9.5 2.5l-7 7" />
            </Window.Close>
          </Window.TitleBar>
          <div className={fill ? "pw__body pw__body--fill" : "pw__body"}>{children}</div>
        </div>
        {DIRECTIONS.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
        <span className="pw__grip" aria-hidden="true" />
      </Window.Frame>
    </Window.Root>
  );
}

import { useCallback, useEffect, useRef } from "react";
import {
  Window,
  useWindowManager,
  type Rect,
  type ResizeDirection,
  type Stage,
} from "react-floating-windows";
import { dropTargetAt } from "react-floating-windows/core";
import { Glyph } from "../ui/icons";
import { createThrower, type Thrower } from "../physics/throw";
import { squash, squashTarget } from "../physics/squash";
import { useIsPhone } from "../ui/hooks";
import { useMat } from "./MatContext";
import type { WinSpec } from "./types";

const HANDLES: ResizeDirection[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

/**
 * A window of the library wearing the Toy Box look. The frame, title bar, buttons and handles are
 * the library's parts. The page adds two wrappers inside the frame (`squash`, `body`) for its own
 * landing squash and pick-up lean, and the throw (see physics/throw.ts).
 */
export function ToyWindow({ spec }: { spec: WinSpec }) {
  const store = useWindowManager();
  const mat = useMat();
  const phone = useIsPhone();
  const place = phone && spec.phone ? spec.phone : spec.place;
  const frameRef = useRef<HTMLElement | null>(null);
  const thrower = useRef<Thrower | null>(null);
  const matRef = useRef(mat);
  matRef.current = mat;

  useEffect(() => {
    const instance = createThrower({
      store,
      id: spec.id,
      getFrame: () => frameRef.current,
      onMove: (rect, vx, vy) => matRef.current.field?.nudge(rect, vx, vy),
      onSettle: (rect) => {
        const { settleSnap, onSettle } = matRef.current;
        onSettle?.(spec.id, rect);
        if (!settleSnap) return;
        const bounds = store.getSnapshot().bounds;
        const near = 3;
        const left = rect.x <= near;
        const right = rect.x + rect.width >= bounds.width - near;
        const top = rect.y <= near;
        if (!left && !right && !top) return;
        const target = dropTargetAt(
          {
            x: left ? 0 : right ? bounds.width : rect.x + rect.width / 2,
            y: top ? 0 : rect.y + rect.height / 2,
          },
          bounds,
          12,
        );
        if (target === "maximize") store.maximize(spec.id);
        else if (target !== null) store.snap(spec.id, target);
      },
    });
    thrower.current = instance;
    return () => {
      instance.dispose();
      thrower.current = null;
    };
  }, [store, spec.id]);

  // Pressing a window stops its momentum at once, before the library starts its own gesture.
  const frameRefCallback = useCallback((node: HTMLElement | null) => {
    frameRef.current = node;
    if (node === null) return;
    const onDown = () => {
      thrower.current?.cancel();
      matRef.current.onFirstInteraction?.();
    };
    node.addEventListener("pointerdown", onDown, true);
    return () => node.removeEventListener("pointerdown", onDown, true);
  }, []);

  const onStageChange = (stage: Stage) => {
    if (stage === "snapped" || stage === "maximized") {
      squash(squashTarget(frameRef.current), 0, 1, 0.035);
    }
  };

  return (
    <Window.Root
      id={spec.id}
      title={spec.title}
      defaultOpen
      defaultPosition={{ x: place.x, y: place.y }}
      defaultSize={{ width: place.w, height: place.h }}
      minSize={{ width: spec.min?.w ?? 200, height: spec.min?.h ?? 120 }}
      closeOnEscape={false}
      // The windows mount after hydration; a page that takes focus as it loads is wrong.
      initialFocus={false}
      onRectChange={(rect: Rect) => thrower.current?.rectChange(rect)}
      onRectChangeEnd={(rect: Rect) => thrower.current?.rectChangeEnd(rect)}
      onStageChange={onStageChange}
    >
      <Window.Frame
        ref={frameRefCallback}
        className={`window ${spec.frameClass ?? ""}`}
        data-tone={spec.tone}
      >
        <div className="squash">
          <div className="body">
            <Window.TitleBar className="titlebar">
              <Window.Title className="title">{spec.title}</Window.Title>
              <Window.Minimize className="wbtn wbtn--min">
                <Glyph shape="circle" />
              </Window.Minimize>
              <Window.Maximize className="wbtn wbtn--max">
                <Glyph shape="square" />
              </Window.Maximize>
              <Window.Close className="wbtn wbtn--close">
                <Glyph shape="cross" />
              </Window.Close>
            </Window.TitleBar>
            <div className="content">{spec.body}</div>
          </div>
        </div>
        {HANDLES.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { WindowManager, useWindowManager, useWindows, type Layout } from "react-floating-windows";
type WindowManagerRootProps = ComponentProps<typeof WindowManager.Root>;

export type Field = "acid" | "cobalt" | "tomato" | "paper" | "ink";

type DeskProps = {
  id: string;
  field: Field;
  /** 1-based index, for the corner label. */
  index: number;
  snap?: WindowManagerRootProps["snap"];
  persist?: WindowManagerRootProps["persist"];
  onLayoutChange?: (layout: Layout) => void;
  /** Whether the giant line of this section breathes with the scroll. */
  breathe?: boolean;
  /** What sits in the stage: the giant line, text, controls. */
  children: ReactNode;
  /** The windows (`Window.Root`s). */
  windows: ReactNode;
  /** Called with the section element, for scenes that need it. */
  sectionRef?: React.Ref<HTMLElement>;
  className?: string;
  ariaLabelledBy?: string;
};

/** Windows that were closed or minimized come back from here. */
function DeskBar() {
  const manager = useWindowManager();
  const windows = useWindows();
  const away = windows.filter((info) => !info.isOpen || info.stage === "minimized");
  if (away.length === 0) return null;
  return (
    <nav className="deskbar" aria-label="Closed windows">
      {away.map((info) => (
        <button
          key={info.id}
          type="button"
          onClick={() => {
            if (!info.isOpen) manager.open(info.id);
            else manager.restore(info.id);
          }}
        >
          {info.isOpen ? "Restore" : "Open"} {info.title ?? info.id}
        </button>
      ))}
    </nav>
  );
}

/**
 * One section of the poster: a flat colour field, its own window manager, and a stage that is the
 * manager's boundary, so the giant type, the text and the windows share one coordinate system.
 */
export function Desk({
  id,
  field,
  index,
  snap,
  persist,
  onLayoutChange,
  breathe = true,
  children,
  windows,
  sectionRef,
  className,
  ariaLabelledBy,
}: DeskProps) {
  return (
    <WindowManager.Root snap={snap} persist={persist} onLayoutChange={onLayoutChange}>
      <section
        id={id}
        ref={sectionRef}
        className={className ? `sec ${className}` : "sec"}
        data-field={field}
        data-index={index}
        data-breathe={breathe ? "" : undefined}
        aria-labelledby={ariaLabelledBy}
      >
        <WindowManager.Boundary className="stage">
          {children}
          <WindowManager.SnapPreview className="preview" />
          <DeskBar />
        </WindowManager.Boundary>
      </section>
      {windows}
    </WindowManager.Root>
  );
}

/** Calls `run` once a window with this id has a frame in the DOM; gives up after a few seconds. */
export function useFrame(id: string, run: (frame: HTMLElement) => void | (() => void)) {
  const ref = useRef(run);
  ref.current = run;
  useEffect(() => {
    let raf = 0;
    let cleanup: void | (() => void);
    const started = performance.now();
    const look = () => {
      const frame = document.querySelector<HTMLElement>(`[data-window="${id}"]`);
      if (frame) cleanup = ref.current(frame);
      else if (performance.now() - started < 4000) raf = requestAnimationFrame(look);
    };
    look();
    return () => {
      cancelAnimationFrame(raf);
      if (cleanup) cleanup();
    };
  }, [id]);
}

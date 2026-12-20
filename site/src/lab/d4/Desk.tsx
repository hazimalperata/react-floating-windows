import { useEffect, useId, useRef, type ReactNode } from "react";
import {
  Window,
  WindowManager,
  useWindowManager,
  useWindows,
  type Layout,
  type ResizeDirection,
  type WindowManagerStore,
} from "react-floating-windows";
import { bindRuler, formatRect, log, pushRect, setActiveWindow, setChanging } from "./bus";
import { MIN_H, snapText, type Ctl } from "./files";
import { skinById, type SkinId } from "./skins";

export type DeskTag = "a" | "b";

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

type Geometry = { x: number; y: number; width: number; height: number };

const DESKTOP: Record<string, Geometry> = {
  notes: { x: 120, y: 64, width: 300, height: 200 },
  files: { x: 440, y: 150, width: 300, height: 220 },
  tasks: { x: 240, y: 300, width: 300, height: 200 },
};
const PHONE: Record<string, Geometry> = {
  notes: { x: 14, y: 12, width: 200, height: 130 },
  files: { x: 140, y: 70, width: 200, height: 130 },
  tasks: { x: 40, y: 170, width: 220, height: 130 },
};

export const geometryOf = (id: string, compact: boolean): Geometry =>
  (compact ? PHONE : DESKTOP)[id] ?? DESKTOP.notes!;

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

type WinProps = {
  tag: DeskTag;
  id: string;
  title: string;
  compact: boolean;
  open: boolean;
  skinned: boolean;
  eight: boolean;
  minW?: number;
  onTop?: boolean;
  children: ReactNode;
};

function Win({ tag, id, title, compact, open, skinned, eight, minW, onTop, children }: WinProps) {
  const g = geometryOf(id, compact);
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen={open}
      defaultPosition={{ x: g.x, y: g.y }}
      defaultSize={{ width: g.width, height: g.height }}
      minSize={{ width: minW ?? (compact ? 150 : 200), height: MIN_H }}
      alwaysOnTop={onTop}
      onRectChange={tag === "a" ? (rect) => pushRect(id, rect) : undefined}
      onRectChangeEnd={(rect) => log("event", "onRectChangeEnd", `${id} ${formatRect(rect)}`)}
      onStageChange={(stage) => log("event", "onStageChange", `${id} "${stage}"`)}
      onOpenChange={(value) => log("event", "onOpenChange", `${id} ${value}`)}
    >
      <Window.Frame className={`wf ${skinned ? "window" : "w-night"}`}>
        <Window.TitleBar className={`tb ${skinned ? "titlebar" : "tb-night"}`}>
          <Window.Title className="ttl">{title}</Window.Title>
          <Window.Minimize className={`bt ${skinned ? "btn" : "bt-night"}`}>
            <Icon d="M2 9h8" />
          </Window.Minimize>
          <Window.Maximize className={`bt ${skinned ? "btn" : "bt-night"}`}>
            <Icon d="M2.5 2.5h7v7h-7z" />
          </Window.Maximize>
          <Window.Close className={`bt ${skinned ? "btn" : "bt-night"}`}>
            <Icon d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
          </Window.Close>
        </Window.TitleBar>
        <div className="bd">{children}</div>
        {(eight ? DIRECTIONS : (["bottom-right"] as ResizeDirection[])).map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

function Contents({ id }: { id: string }) {
  if (id === "notes")
    return (
      <>
        <p>Drag me by the title bar.</p>
        <p className="dim">Resize from the corner.</p>
      </>
    );
  if (id === "files")
    return (
      <ul>
        <li>report.pdf</li>
        <li>photo.png</li>
        <li>todo.txt</li>
      </ul>
    );
  return (
    <ul>
      <li>Try the keyboard</li>
      <li>Resize from a corner</li>
      <li>Reload the page</li>
    </ul>
  );
}

/** Hands the store to the page, and turns the running gesture into the amber of the live numbers. */
function StoreGrab({ tag, onStore }: { tag: DeskTag; onStore: (tag: DeskTag, store: WindowManagerStore) => void }) {
  const store = useWindowManager();
  useEffect(() => {
    onStore(tag, store);
    let gestureId: string | null = null;
    let activeId: string | null | undefined;
    const check = () => {
      const snapshot = store.getSnapshot();
      const next = snapshot.gesture?.id ?? null;
      if (next !== gestureId) {
        if (gestureId && tag === "a") setChanging(gestureId, false);
        if (next && tag === "a") setChanging(next, true);
        gestureId = next;
      }
      if (snapshot.activeId !== activeId) {
        activeId = snapshot.activeId;
        if (tag === "a") setActiveWindow(activeId);
      }
    };
    check();
    return store.subscribe(check);
  }, [store, tag, onStore]);
  return null;
}

/** Windows that were closed come back through the library's own trigger part. */
function Tray() {
  const windows = useWindows();
  const seen = useRef(new Set<string>());
  for (const info of windows) if (info.isOpen) seen.current.add(info.id);
  const closed = windows.filter((info) => !info.isOpen && seen.current.has(info.id));
  if (closed.length === 0) return null;
  return (
    <div className="tray">
      {closed.map((info) => (
        <Window.Trigger key={info.id} windowId={info.id} className="tray-btn">
          Open {info.title ?? info.id}
        </Window.Trigger>
      ))}
    </div>
  );
}

/** The taskbar of the snippet, as written: one button per window, plus tile and cascade. */
function Taskbar() {
  const manager = useWindowManager();
  const windows = useWindows();
  return (
    <nav className="taskbar" aria-label="Windows">
      {windows.map((win) => (
        <button
          key={win.id}
          type="button"
          className="task"
          aria-pressed={win.isActive}
          data-closed={win.isOpen ? undefined : ""}
          onClick={() => {
            if (!win.isOpen) manager.open(win.id);
            else manager.activate(win.id);
          }}
        >
          {win.title ?? win.id}
        </button>
      ))}
      <button type="button" className="task task-act" onClick={() => manager.tile(8)}>
        Tile
      </button>
      <button type="button" className="task task-act" onClick={() => manager.cascade()}>
        Cascade
      </button>
    </nav>
  );
}

/** Dots at the snap grid (24 px when there is none), so a grid prop is something you can see. */
function DeskGrid({ size }: { size: number }) {
  const id = useId();
  return (
    <svg className="desk-grid" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <rect width="1.5" height="1.5" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const RULER_X = Array.from({ length: 11 }, (_v, i) => i * 100);
const RULER_Y = Array.from({ length: 9 }, (_v, i) => i * 100);

function Rulers({ markers }: { markers: boolean }) {
  const x = useRef<HTMLDivElement>(null);
  const y = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!markers) return;
    bindRuler(x.current, y.current);
    return () => bindRuler(null, null);
  }, [markers]);
  return (
    <>
      <div className="ruler ruler-x" aria-hidden="true">
        {RULER_X.map((n) => (
          <span key={n} style={{ left: n }}>
            {n}
          </span>
        ))}
        <div className="mark" ref={x} />
      </div>
      <div className="ruler ruler-y" aria-hidden="true">
        {RULER_Y.map((n) => (
          <span key={n} style={{ top: n }}>
            {n}
          </span>
        ))}
        <div className="mark" ref={y} />
      </div>
    </>
  );
}

type DeskProps = {
  ctl: Ctl;
  compact: boolean;
  eight: boolean;
  visible: boolean;
  onStore: (tag: DeskTag, store: WindowManagerStore) => void;
};

function snapOf(ctl: Ctl) {
  return { zones: ctl.zones, edges: ctl.edges, grid: ctl.grid > 0 ? ctl.grid : null };
}

const cycleOf = (ctl: Ctl) => (ctl.cycleKey === "off" ? false : ctl.cycleKey);

export function DeskA({
  ctl,
  compact,
  eight,
  visible,
  skin,
  showTaskbar,
  onStore,
  introPending,
}: DeskProps & { skin: SkinId | null; showTaskbar: boolean; introPending: boolean }) {
  const skinned = skin !== null;
  return (
    <WindowManager.Root
      snap={snapOf(ctl)}
      cycleKey={cycleOf(ctl)}
      labels={{
        moved: ({ x, y }) => `Moved to ${Math.round(x)}, ${Math.round(y)}`,
        resized: ({ width, height }) => `Resized to ${Math.round(width)} by ${Math.round(height)}`,
      }}
    >
      <StoreGrab tag="a" onStore={onStore} />
      {skinned ? <style data-skin={skin}>{skinById(skin).css}</style> : null}
      <div className="desk-shell" data-visible={visible ? "" : undefined} inert={!visible} data-tag="a">
        <div className="corner" aria-hidden="true" />
        <Rulers markers />
        <WindowManager.Boundary className="desk">
          <DeskGrid size={ctl.grid > 0 ? ctl.grid : 24} />
          <WindowManager.SnapPreview className="preview" />
        </WindowManager.Boundary>
        <Tray />
        {showTaskbar ? <Taskbar /> : null}
      </div>
      <Win tag="a" id="notes" title="Notes" compact={compact} open={!introPending} skinned={skinned} eight={eight} minW={ctl.minW} onTop={ctl.onTop}>
        <Contents id="notes" />
      </Win>
      <Win tag="a" id="files" title="Files" compact={compact} open={!introPending} skinned={skinned} eight={eight}>
        <Contents id="files" />
      </Win>
      <Win tag="a" id="tasks" title="Tasks" compact={compact} open={!introPending} skinned={skinned} eight={eight}>
        <Contents id="tasks" />
      </Win>
    </WindowManager.Root>
  );
}

export function DeskB({
  ctl,
  compact,
  eight,
  visible,
  onStore,
  onLayout,
}: DeskProps & { onLayout: (layout: Layout) => void }) {
  return (
    <WindowManager.Root
      snap={snapOf(ctl)}
      cycleKey={cycleOf(ctl)}
      persist={{ key: "my-app:desk" }}
      onLayoutChange={onLayout}
    >
      <StoreGrab tag="b" onStore={onStore} />
      <div className="desk-shell" data-visible={visible ? "" : undefined} inert={!visible} data-tag="b">
        <div className="corner" aria-hidden="true" />
        <Rulers markers={false} />
        <WindowManager.Boundary className="desk">
          <DeskGrid size={ctl.grid > 0 ? ctl.grid : 24} />
          <WindowManager.SnapPreview className="preview" />
        </WindowManager.Boundary>
        <Tray />
      </div>
      <Win tag="b" id="notes" title="Notes" compact={compact} open skinned={false} eight={eight}>
        <Contents id="notes" />
      </Win>
      <Win tag="b" id="files" title="Files" compact={compact} open skinned={false} eight={eight}>
        <Contents id="files" />
      </Win>
      <Win tag="b" id="tasks" title="Tasks" compact={compact} open skinned={false} eight={eight}>
        <Contents id="tasks" />
      </Win>
    </WindowManager.Root>
  );
}

export { snapText };

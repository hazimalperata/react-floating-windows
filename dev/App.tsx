import { useState, type ReactNode } from "react";
import {
  Window,
  WindowManager,
  useWindow,
  useWindowManager,
  useWindows,
  type ResizeDirection,
} from "../src";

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

const STEP = 24;

/** Icons are drawn, not typed: a button with visible text would not get its default label. */
function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Buttons for the pointer-free: every move, resize and snap a drag can do, built from
 * `useWindow()`, behind a disclosure button. A plain group of buttons, not an ARIA menu, which
 * would promise arrow-key navigation. The title bar's arrow keys do the same without it.
 */
function WindowMenu() {
  const win = useWindow();
  const [open, setOpen] = useState(false);
  const items: [string, () => void][] = [
    ["Move left", () => win.moveBy({ x: -STEP, y: 0 })],
    ["Move right", () => win.moveBy({ x: STEP, y: 0 })],
    ["Move up", () => win.moveBy({ x: 0, y: -STEP })],
    ["Move down", () => win.moveBy({ x: 0, y: STEP })],
    ["Wider", () => win.resizeBy({ width: STEP, height: 0 })],
    ["Narrower", () => win.resizeBy({ width: -STEP, height: 0 })],
    ["Taller", () => win.resizeBy({ width: 0, height: STEP })],
    ["Shorter", () => win.resizeBy({ width: 0, height: -STEP })],
    ["Snap left", () => win.snap("left")],
    ["Snap right", () => win.snap("right")],
    ["Restore", () => win.restore()],
  ];
  return (
    <div className="menu-anchor">
      <button
        type="button"
        className="icon-button"
        aria-label="Move and size"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon path="M2 3h8M2 6h8M2 9h8" />
      </button>
      {open ? (
        <div
          role="group"
          aria-label="Move and size"
          className="menu"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              setOpen(false);
            }
          }}
        >
          {items.map(([label, run], index) => (
            <button key={label} type="button" autoFocus={index === 0} onClick={run}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

type PanelProps = {
  id: string;
  title: string;
  x: number;
  y: number;
  children: ReactNode;
};

function Panel({ id, title, x, y, children }: PanelProps) {
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen
      defaultPosition={{ x, y }}
      defaultSize={{ width: 340, height: 220 }}
      minSize={{ width: 220, height: 120 }}
    >
      <Window.Frame className="window">
        <Window.TitleBar className="titlebar">
          <Window.Title className="title">{title}</Window.Title>
          <WindowMenu />
          <Window.Minimize className="icon-button">
            <Icon path="M2 9h8" />
          </Window.Minimize>
          <Window.Maximize className="icon-button">
            <Icon path="M2.5 2.5h7v7h-7z" />
          </Window.Maximize>
          <Window.Close className="icon-button">
            <Icon path="M2.5 2.5l7 7M9.5 2.5l-7 7" />
          </Window.Close>
        </Window.TitleBar>
        <div className="content">{children}</div>
        {DIRECTIONS.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

/** One button per window, built from `useWindows()`: open, restore, focus or minimize. */
function Taskbar() {
  const store = useWindowManager();
  const windows = useWindows();
  return (
    <nav className="taskbar" aria-label="Windows">
      {windows.map((info) => (
        <button
          key={info.id}
          type="button"
          className="task"
          aria-pressed={info.isActive}
          data-minimized={info.stage === "minimized" ? "" : undefined}
          data-closed={info.isOpen ? undefined : ""}
          onClick={() => {
            if (!info.isOpen) store.open(info.id);
            else if (info.stage === "minimized") store.restore(info.id);
            else if (info.isActive) store.minimize(info.id);
            else store.activate(info.id);
          }}
        >
          {info.title ?? info.id}
        </button>
      ))}
      <span className="spacer" />
      <button type="button" className="task" onClick={() => store.tile(8)}>
        Tile
      </button>
      <button type="button" className="task" onClick={() => store.cascade()}>
        Cascade
      </button>
    </nav>
  );
}

export function App() {
  return (
    <WindowManager.Root
      snap={{ zones: true, edges: true, windows: true }}
      persist={{ key: "react-floating-windows:playground" }}
    >
      <p className="hint">
        Drag a title bar to an edge to snap. Focus a title bar: arrow keys move, Shift and arrows
        resize. F6 switches windows.
      </p>
      <WindowManager.Boundary className="desk">
        <WindowManager.SnapPreview className="preview" />
      </WindowManager.Boundary>
      <Taskbar />
      <Panel id="notes" title="Notes" x={32} y={24}>
        <textarea aria-label="Notes" defaultValue="Windows remember where you left them." />
      </Panel>
      <Panel id="files" title="Files" x={200} y={120}>
        <ul>
          <li>report.pdf</li>
          <li>photo.png</li>
          <li>todo.txt</li>
        </ul>
      </Panel>
      <Panel id="tasks" title="Tasks" x={380} y={60}>
        <ul>
          <li>Try the keyboard</li>
          <li>Resize from a corner</li>
          <li>Reload the page</li>
        </ul>
      </Panel>
    </WindowManager.Root>
  );
}

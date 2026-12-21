import { Window, WindowManager, useWindows } from "react-floating-windows";
import "./taskbar.css";

function Taskbar() {
  const windows = useWindows();
  return (
    <nav aria-label="Windows" className="taskbar">
      {windows.map((win) => (
        // Opens its window, brings it forward when it is behind, and minimizes the active one.
        <Window.Trigger
          key={win.id}
          windowId={win.id}
          action="toggle-minimize"
          minimizeTarget
          className="taskbar-button"
        >
          {win.title ?? win.id}
        </Window.Trigger>
      ))}
    </nav>
  );
}

type PanelProps = { id: string; title: string; x: number; y: number; defaultOpen?: boolean };

function Panel({ id, title, x, y, defaultOpen = true }: PanelProps) {
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen={defaultOpen}
      defaultPosition={{ x, y }}
      defaultSize={{ width: 240, height: 140 }}
    >
      <Window.Frame className="taskbar-window">
        <Window.TitleBar className="taskbar-titlebar">
          <Window.Title className="taskbar-title">{title}</Window.Title>
          <Window.Minimize>–</Window.Minimize>
          <Window.Maximize>□</Window.Maximize>
          <Window.Close>×</Window.Close>
        </Window.TitleBar>
        <p className="taskbar-content">Nothing here yet.</p>
      </Window.Frame>
    </Window.Root>
  );
}

export default function Desktop() {
  return (
    <WindowManager.Root snap={{ zones: true }}>
      <div className="taskbar-desktop">
        {/* The bar is outside the boundary: a maximized window stops above it, and one that is
            dragged down or shrinks into its button is cut off where the bar starts. */}
        <WindowManager.Boundary className="taskbar-area" />
        <Taskbar />
      </div>
      <Panel id="notes" title="Notes" x={16} y={16} />
      <Panel id="files" title="Files" x={44} y={72} />
      <Panel id="tasks" title="Tasks" x={72} y={128} defaultOpen={false} />
    </WindowManager.Root>
  );
}

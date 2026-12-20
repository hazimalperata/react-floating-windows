import { Window, WindowManager, useWindowManager, useWindows } from "react-floating-windows";

function Taskbar() {
  const manager = useWindowManager();
  const windows = useWindows();
  return (
    <nav aria-label="Windows" style={{ display: "flex", gap: 4 }}>
      {windows.map((win) => (
        <button
          key={win.id}
          type="button"
          aria-pressed={win.isActive}
          // open() also brings a minimized window back; activate() would not.
          onClick={() => (win.isActive ? manager.minimize(win.id) : manager.open(win.id))}
        >
          {win.title ?? win.id}
        </button>
      ))}
    </nav>
  );
}

function Panel({ id, title, x, y }: { id: string; title: string; x: number; y: number }) {
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen
      defaultPosition={{ x, y }}
      defaultSize={{ width: 240, height: 140 }}
    >
      <Window.Frame style={{ background: "Canvas", border: "1px solid" }}>
        <Window.TitleBar style={{ display: "flex", padding: "4px 16px" }}>
          <Window.Title style={{ flex: 1 }}>{title}</Window.Title>
          <Window.Minimize>–</Window.Minimize>
          <Window.Maximize>□</Window.Maximize>
          <Window.Close>×</Window.Close>
        </Window.TitleBar>
        <p>Nothing here yet.</p>
      </Window.Frame>
    </Window.Root>
  );
}

export default function Desktop() {
  return (
    <WindowManager.Root>
      <WindowManager.Boundary style={{ height: 420 }} />
      <Taskbar />
      <Panel id="notes" title="Notes" x={16} y={16} />
      <Panel id="files" title="Files" x={64} y={64} />
      <Panel id="tasks" title="Tasks" x={112} y={112} />
    </WindowManager.Root>
  );
}

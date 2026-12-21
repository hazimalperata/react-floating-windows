import { Window, WindowManager } from "react-floating-windows";
import "./motion.css";

function Panel({
  id,
  title,
  x,
  y,
  size,
}: {
  id: string;
  title: string;
  x: number;
  y: number;
  size?: { width: number; height: number };
}) {
  return (
    <Window.Root id={id} title={title} defaultOpen defaultPosition={{ x, y }} defaultSize={size}>
      {/* The window minimizes into this button and comes back out of it. */}
      <Window.Trigger minimizeTarget className="dock-button">
        {title}
      </Window.Trigger>
      <Window.Frame className="motion-window">
        <Window.TitleBar className="motion-titlebar">
          <Window.Title className="motion-title">{title}</Window.Title>
          <Window.Minimize>–</Window.Minimize>
          <Window.Maximize>□</Window.Maximize>
          <Window.Close>×</Window.Close>
        </Window.TitleBar>
        <p className="motion-content">Open, close, minimize and maximize this window.</p>
      </Window.Frame>
    </Window.Root>
  );
}

export default function MotionDesk() {
  return (
    <WindowManager.Root snap={{ zones: true }}>
      {/* The dock is inside the boundary, which clips the frames: a window shrinking into a
          button outside it would be cut off on its way. */}
      <WindowManager.Boundary className="motion-desk">
        <nav aria-label="Dock" className="dock">
          <Panel id="notes" title="Notes" x={24} y={24} />
          <Panel id="files" title="Files" x={300} y={48} size={{ width: 240, height: 150 }} />
        </nav>
      </WindowManager.Boundary>
    </WindowManager.Root>
  );
}

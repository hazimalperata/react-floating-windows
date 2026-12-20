import { Window, WindowManager, useWindow } from "react-floating-windows";

const STEP = 24;

function WindowActions() {
  const win = useWindow();
  const actions: [string, () => void][] = [
    ["Move left", () => win.moveBy({ x: -STEP, y: 0 })],
    ["Move right", () => win.moveBy({ x: STEP, y: 0 })],
    ["Move up", () => win.moveBy({ x: 0, y: -STEP })],
    ["Move down", () => win.moveBy({ x: 0, y: STEP })],
    ["Wider", () => win.resizeBy({ width: STEP, height: 0 })],
    ["Taller", () => win.resizeBy({ width: 0, height: STEP })],
  ];
  return (
    <div role="group" aria-label="Window actions" style={{ display: "flex", flexWrap: "wrap" }}>
      {actions.map(([label, run]) => (
        <button key={label} type="button" onClick={run}>
          {label}
        </button>
      ))}
      {/* These parts announce what they did to screen readers; the hook's actions do not. */}
      <Window.Snap zone="left">Snap left</Window.Snap>
      <Window.Snap zone="right">Snap right</Window.Snap>
      <Window.Maximize>{win.stage === "maximized" ? "Restore" : "Maximize"}</Window.Maximize>
    </div>
  );
}

export default function KeyboardMenu() {
  return (
    <WindowManager.Root>
      <WindowManager.Boundary style={{ height: 420 }} />
      <Window.Root id="notes" title="Notes" defaultOpen defaultSize={{ width: 320, height: 160 }}>
        <Window.Frame style={{ background: "Canvas", border: "1px solid" }}>
          <Window.TitleBar style={{ display: "flex", padding: "4px 16px" }}>
            <Window.Title style={{ flex: 1 }}>Notes</Window.Title>
            <Window.Close>×</Window.Close>
          </Window.TitleBar>
          <WindowActions />
        </Window.Frame>
      </Window.Root>
    </WindowManager.Root>
  );
}

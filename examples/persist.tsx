import { Window, WindowManager } from "react-floating-windows";

export default function Persist() {
  return (
    <WindowManager.Root persist={{ key: "notes-desk" }}>
      <WindowManager.Boundary style={{ height: 420 }} />
      <Window.Root
        id="notes"
        title="Notes"
        defaultOpen
        defaultPosition={{ x: 24, y: 24 }}
        defaultSize={{ width: 280, height: 160 }}
      >
        <Window.Frame style={{ background: "Canvas", border: "1px solid" }}>
          <Window.TitleBar style={{ display: "flex", padding: "4px 16px" }}>
            <Window.Title style={{ flex: 1 }}>Notes</Window.Title>
            <Window.Close>×</Window.Close>
          </Window.TitleBar>
          <p>Call the printer before noon.</p>
        </Window.Frame>
      </Window.Root>
    </WindowManager.Root>
  );
}

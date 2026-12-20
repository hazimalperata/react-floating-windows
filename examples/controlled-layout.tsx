import { useState } from "react";
import { Window, WindowManager, type Layout } from "react-floating-windows";

const home: Layout = {
  version: 1,
  windows: {
    notes: {
      open: true,
      rect: { x: 24, y: 24, width: 280, height: 160 },
      stage: "normal",
      zone: null,
      restoreRect: null,
      prevStage: null,
    },
  },
  order: ["notes"],
  activeId: "notes",
};

export default function ControlledLayout() {
  const [layout, setLayout] = useState(home);
  return (
    <WindowManager.Root layout={layout} onLayoutChange={setLayout}>
      <button type="button" onClick={() => setLayout(home)}>
        Reset layout
      </button>
      <WindowManager.Boundary style={{ height: 420 }} />
      <Window.Root id="notes" title="Notes">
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

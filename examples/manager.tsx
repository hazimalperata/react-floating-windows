import { Window, WindowManager, createWindowManager } from "react-floating-windows";

// Made once, outside any component: it outlives the root and can be driven from anywhere.
const manager = createWindowManager({ snap: { edges: true } });

export default function ManagedDesk() {
  return (
    <>
      <button type="button" onClick={() => manager.open("notes")}>
        Open notes
      </button>
      <WindowManager.Root manager={manager}>
        <WindowManager.Boundary style={{ height: 420 }} />
        <Window.Root id="notes" title="Notes" defaultOpen defaultSize={{ width: 280, height: 160 }}>
          <Window.Frame style={{ background: "Canvas", border: "1px solid" }}>
            <Window.TitleBar style={{ display: "flex", padding: "4px 16px" }}>
              <Window.Title style={{ flex: 1 }}>Notes</Window.Title>
              <Window.Close>×</Window.Close>
            </Window.TitleBar>
          </Window.Frame>
        </Window.Root>
      </WindowManager.Root>
    </>
  );
}

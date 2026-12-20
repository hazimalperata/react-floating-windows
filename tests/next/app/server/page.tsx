import { Window, WindowManager } from "react-floating-windows";

// No directive anywhere in this route: the parts are used straight from the package, in a
// Server Component.
export default function ServerPage() {
  return (
    <main>
      <h1>Server</h1>
      <WindowManager.Root>
        <WindowManager.Boundary style={{ width: 600, height: 400 }} />
        <Window.Trigger windowId="notes">Open notes</Window.Trigger>
        <Window.Root
          id="notes"
          title="Notes"
          defaultOpen
          defaultPosition={{ x: 20, y: 20 }}
          defaultSize={{ width: 300, height: 200 }}
        >
          <Window.Frame style={{ border: "1px solid black", background: "white" }}>
            <Window.TitleBar style={{ display: "flex", height: 32, background: "lightgray" }}>
              <Window.Title style={{ flex: 1 }}>Notes</Window.Title>
              <Window.Close>Close</Window.Close>
            </Window.TitleBar>
            <Window.ResizeHandle direction="bottom-right" />
          </Window.Frame>
        </Window.Root>
      </WindowManager.Root>
    </main>
  );
}

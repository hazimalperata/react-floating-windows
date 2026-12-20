import { Window, WindowManager, parseLayout } from "react-floating-windows";
import { resolveLength } from "react-floating-windows/core";

// Both values are computed here, on the server: `parseLayout` from the main entry, which a
// Server Component can import, and a geometry helper from the core entry, where they live.
const layout = parseLayout(
  {
    version: 1,
    windows: {
      notes: {
        open: true,
        rect: { x: 40, y: 30, width: 300, height: 200 },
        stage: "normal",
        zone: null,
        restoreRect: null,
        prevStage: null,
      },
    },
    order: ["notes"],
    activeId: "notes",
  },
  1,
);

export default function LayoutOnServerPage() {
  if (layout === null) throw new Error("the literal layout did not parse");
  return (
    <main>
      <h1>Layout on server</h1>
      <p data-testid="resolved">{resolveLength("50%", 600)}</p>
      <WindowManager.Root defaultLayout={layout}>
        <WindowManager.Boundary style={{ width: 600, height: 400 }} />
        <Window.Trigger windowId="notes">Open notes</Window.Trigger>
        <Window.Root id="notes" title="Notes" defaultOpen>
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

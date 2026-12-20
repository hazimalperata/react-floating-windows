import { Window, WindowManager, type ResizeDirection } from "react-floating-windows";

const handles: ResizeDirection[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

export default function Basic() {
  return (
    <WindowManager.Root>
      <WindowManager.Boundary style={{ height: 420 }} />
      <Window.Root id="notes" title="Notes" defaultOpen defaultSize={{ width: 280, height: 180 }}>
        <Window.Trigger>Open notes</Window.Trigger>
        <Window.Frame style={{ background: "Canvas", border: "1px solid" }}>
          <Window.TitleBar style={{ display: "flex", padding: "4px 16px" }}>
            <Window.Title style={{ flex: 1 }}>Notes</Window.Title>
            <Window.Close>×</Window.Close>
          </Window.TitleBar>
          <p>Call the printer before noon.</p>
          {handles.map((direction) => (
            <Window.ResizeHandle key={direction} direction={direction} />
          ))}
        </Window.Frame>
      </Window.Root>
    </WindowManager.Root>
  );
}

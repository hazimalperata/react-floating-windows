import { Window, WindowManager, type ResizeDirection } from "react-floating-windows";
import "./styled.css";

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

export default function Styled() {
  return (
    <WindowManager.Root snap={{ zones: true, edges: true }}>
      <WindowManager.Boundary className="desk">
        <WindowManager.SnapPreview className="preview" />
      </WindowManager.Boundary>
      <Window.Root id="notes" title="Notes" defaultOpen defaultSize={{ width: 280, height: 180 }}>
        <Window.Trigger>Open notes</Window.Trigger>
        <Window.Frame className="window">
          <Window.TitleBar className="titlebar">
            <Window.Title className="title">Notes</Window.Title>
            <Window.Close className="close">×</Window.Close>
          </Window.TitleBar>
          <p className="content">Call the printer before noon.</p>
          {handles.map((direction) => (
            <Window.ResizeHandle key={direction} direction={direction} />
          ))}
        </Window.Frame>
      </Window.Root>
    </WindowManager.Root>
  );
}

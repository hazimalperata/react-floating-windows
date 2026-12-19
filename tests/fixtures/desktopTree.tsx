import { Window, WindowManager } from "../../src";

/**
 * One tree for the server test and the hydration test, so what the browser hydrates is
 * what the server produced. A root, a boundary, a trigger and an open window with parts.
 */
export function DesktopTree() {
  return (
    <WindowManager.Root>
      <WindowManager.Boundary data-testid="boundary" style={{ width: 800, height: 600 }} />
      <Window.Trigger windowId="notes">Open notes</Window.Trigger>
      <Window.Root id="notes" title="Notes" defaultOpen>
        <Window.Frame>
          <Window.Title>Notes</Window.Title>
          <Window.Minimize />
          <Window.Maximize />
          <Window.Snap zone="left" />
          <Window.Close />
        </Window.Frame>
      </Window.Root>
    </WindowManager.Root>
  );
}

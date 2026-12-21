/**
 * The one content file of the landing page. Every statement the page makes about the library comes
 * from here or from the repository itself (the README, the sizes the check compares). Nothing
 * else may be claimed: no invented numbers, users, quotes, logos or comparisons.
 */

export const NAME = "react-floating-windows";

/** One sentence each; each place on the site picks the one that fits its voice. */
export const TAGLINES = [
  "Floating windows for React: draggable, resizable, snappable and keyboard-accessible, with no styles.",
  "A window manager for React that you style yourself.",
  "React components for desktop-style windows: you write the CSS, the library handles behaviour.",
  "Movable, resizable windows inside a page, with focus, stacking and saved layouts handled for you.",
] as const;

export const INSTALL = "npm install react-floating-windows";

export const LINKS = {
  github: "https://github.com/hazimalperata/react-floating-windows",
  npm: "https://www.npmjs.com/package/react-floating-windows",
} as const;

export const LICENSE = "MIT";

/** Shown as measured facts, never with words such as tiny, lightweight or blazing. */
export const NUMBERS = {
  runtimeDependencies: 0,
  parts: 15,
  hooks: 3,
  resizeHandles: 8,
  reactVersions: "React 18 and 19",
  engines: "Chromium, Firefox and WebKit",
  /** min + gzip, React and React DOM excluded, measured by the project's size check. */
  reactEntryKb: 24.24,
  /** The framework-free core on its own, min + gzip. */
  coreEntryKb: 11.09,
  dragThresholdPx: 3,
  defaultKeyboardStepPx: 16,
  snapThresholdPx: 12,
} as const;

/** What it does, in the words a developer would use. Grouped; a place on the page need not show all. */
export const CAPABILITIES = [
  {
    group: "Move and resize",
    items: [
      "Drag a window by its title bar or by any drag handle",
      "Resize from eight handles: four edges and four corners",
      "Minimum size, maximum size and aspect ratio per window",
      "Windows may leave the boundary while part of their top edge stays on it, or stay entirely inside it",
    ],
  },
  {
    group: "Snap",
    items: [
      "Drop zones at the edges and corners: halves, quarters and maximize",
      "A snap preview that shows where the window will land",
      "Snapped windows resize together when the line between them is dragged",
      "Windows snap flush to each other and to the boundary's edges",
      "A snap grid, used by drags and by the arrow keys",
    ],
  },
  {
    group: "Window states",
    items: [
      "Minimize, maximize, restore and close, as parts or from code",
      "Opening, closing, minimizing and maximizing can be animated with your own CSS, down into a taskbar button",
      "Always-on-top windows",
      "Tile and cascade every window with one call",
      "Controlled or uncontrolled open state",
    ],
  },
  {
    group: "Keyboard and accessibility",
    items: [
      "Arrow keys move a window, Shift and arrow keys resize it, Enter maximizes",
      "F6 moves focus from window to window",
      "Each window is a named, non-modal dialog; moves and resizes are announced",
      "Focus returns to what opened a window when it closes",
      "Every label can be translated",
      "Methods for moving, resizing and snapping without dragging",
    ],
  },
  {
    group: "Layout",
    items: [
      "Save the layout to storage with one prop, restored before the first paint",
      "Control the whole layout from your state, or just listen to changes",
      "A saved layout remembers windows that are not mounted",
    ],
  },
  {
    group: "Yours to style",
    items: [
      "No stylesheet, no class names, no colours",
      "State on the DOM as data attributes: active, dragging, resizing, stage",
      "The live rectangle as CSS variables",
      "Render any part as your own element or component",
    ],
  },
  {
    group: "Fits your stack",
    items: [
      "Works with React 18 and 19",
      "Parts can be written directly in a Next.js Server Component",
      "A framework-free core you can use without React",
      "No runtime dependencies",
    ],
  },
] as const;

export const KEYS = [
  { keys: ["Tab"], does: "Focus a window's title bar" },
  { keys: ["←", "↑", "→", "↓"], does: "Move the window one step" },
  { keys: ["Shift", "←↑→↓"], does: "Resize it from the bottom-right corner" },
  { keys: ["Enter"], does: "Maximize, and again to restore" },
  { keys: ["F6"], does: "Focus the next window (Shift + F6: the previous one)" },
  { keys: ["Esc"], does: "Cancel a drag in progress" },
] as const;

export const DATA_ATTRIBUTES = [
  "data-active",
  "data-topmost",
  "data-dragging",
  "data-resizing",
  "data-open",
  'data-stage="normal | minimized | maximized | snapped"',
  "data-zone",
] as const;

export const CSS_VARIABLES = [
  "--window-x",
  "--window-y",
  "--window-width",
  "--window-height",
  "--window-z",
] as const;

export const PARTS = {
  WindowManager: ["Root", "Boundary", "Viewport", "SnapPreview"],
  Window: [
    "Root",
    "Trigger",
    "Frame",
    "TitleBar",
    "Title",
    "DragHandle",
    "ResizeHandle",
    "Close",
    "Minimize",
    "Maximize",
    "Snap",
  ],
  hooks: ["useWindowManager", "useWindow", "useWindows"],
} as const;

/** Code a visitor may be shown. Each was checked against the library's source. */
export const SNIPPETS = {
  basic: `import { Window, WindowManager } from "react-floating-windows";

export function Desk() {
  return (
    <WindowManager.Root snap={{ zones: true }}>
      <WindowManager.Boundary className="desk" />
      <WindowManager.SnapPreview className="preview" />

      <Window.Root id="notes" title="Notes" defaultOpen>
        <Window.Frame className="window">
          <Window.TitleBar className="titlebar">
            <Window.Title>Notes</Window.Title>
            <Window.Minimize />
            <Window.Maximize />
            <Window.Close />
          </Window.TitleBar>
          <p>Drag me by the title bar.</p>
          <Window.ResizeHandle direction="bottom-right" />
        </Window.Frame>
      </Window.Root>
    </WindowManager.Root>
  );
}`,
  css: `.window[data-active] {
  box-shadow: 0 6px 18px rgb(0 0 0 / 0.25);
}
.window[data-dragging],
.window[data-resizing] {
  opacity: 0.92;
}
.window[data-stage="maximized"] {
  border-radius: 0;
}
.titlebar {
  cursor: grab;
}
.titlebar[data-dragging] {
  cursor: grabbing;
}`,
  taskbar: `import { useWindowManager, useWindows } from "react-floating-windows";

function Taskbar() {
  const manager = useWindowManager();
  const windows = useWindows();
  return (
    <nav aria-label="Windows">
      {windows.map((win) => (
        <button
          key={win.id}
          aria-pressed={win.isActive}
          onClick={() => manager.open(win.id)}
        >
          {win.title ?? win.id}
        </button>
      ))}
      <button onClick={() => manager.tile(8)}>Tile</button>
      <button onClick={() => manager.cascade()}>Cascade</button>
    </nav>
  );
}`,
  persist: `<WindowManager.Root persist={{ key: "my-app:desk" }}>
  {/* every window comes back where it was */}
</WindowManager.Root>`,
  core: `import { createWindowManager } from "react-floating-windows/core";

const manager = createWindowManager({ snap: { zones: true } });
manager.setBounds({ width: 800, height: 600 });
manager.register({ id: "a", open: true, size: { width: 300, height: 200 } });
manager.subscribe(() => console.log(manager.getSnapshot().windows.a?.rect));
manager.moveTo("a", { x: 100, y: 80 });`,
} as const;

/** Said plainly somewhere on the page, so it promises nothing false. */
export const HONEST = [
  "It ships no styles: the look is yours to write.",
  "These are not modal dialogs: no backdrop and no focus trap.",
  "Snapping while dragging is off until you turn it on.",
  "Windows appear after hydration; the server renders the boundary and the triggers.",
] as const;

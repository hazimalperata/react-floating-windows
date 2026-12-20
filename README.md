<!-- Banner, badges and the demo link go here once the repository is renamed and the demo site is up. -->

# react-floating-windows

Floating windows for React: draggable, resizable, snappable and usable from the keyboard, managed together. The parts have no styles of their own, and the window manager underneath works without React.

## What it does

- **Drag and resize.** Drag a window by its title bar and resize it from any of eight edges and corners. Mouse, touch and pen all work.
- **Keyboard.** Arrow keys on the title bar move a window, Shift and the arrow keys resize it, F6 moves between windows. Moves, resizes and stage changes are announced to screen readers.
- **Stages.** Minimize, maximize, restore and close. Windows stack, and a window can stay above all others.
- **Snapping.** Snap to the edges of the area, to other windows, to a grid, or into a half or a quarter of the area, with a preview while you drag.
- **Focus.** Focus moves into a window when it opens and comes back when it closes or minimizes.
- **Layouts.** Save the arrangement to storage, or hold it in your own state and change it from code.
- **Unstyled.** The parts are plain elements. They report their state as data attributes and CSS variables, and each one can render your own element through a `render` prop.
- **No React underneath.** The window manager is a separate entry point with no React import. Server rendering and Server Components are supported.

## Install

```sh
npm install react-floating-windows
```

React and React DOM are peer dependencies.

## Quick start

<!-- example: examples/basic.tsx -->

```tsx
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
```

`WindowManager.Root` holds the windows' state. `WindowManager.Boundary` is the area they live in; it needs a size, and windows wait until it has one. Each `Window.Root` registers one window under a unique `id`, and `Window.Frame` is the window itself.

The window above has a border and nothing else: the library ships no styles. [`examples/styled.tsx`](examples/styled.tsx) and [`examples/styled.css`](examples/styled.css) show the same window styled with the data attributes described under [Styling](#styling).

## Parts

Every part accepts the props of its element, plus `className` and `style` (each may be a function of the window's state) and `render` (see below). The state a function receives is `{ id, open, active, topmost, stage, zone, dragging, resizing }`.

| Part                        | What it renders                                                                                                                  | Main props                                                                                                                                                                                                                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WindowManager.Root`        | No element of its own. After mount it adds a visually hidden live region and the title bar's help text.                          | `snap`, `keepInBounds`, `grabArea`, `cascadeOffset`, `layout`, `defaultLayout`, `onLayoutChange`, `persist`, `cycleKey`, `labels`, `manager`                                                                                                                                                                      |
| `WindowManager.Boundary`    | A positioned `div` inside your page. Windows stay within it.                                                                     |                                                                                                                                                                                                                                                                                                                   |
| `WindowManager.Viewport`    | A `div` fixed over the whole viewport, rendered into `document.body` once mounted. Use it instead of a boundary.                 |                                                                                                                                                                                                                                                                                                                   |
| `WindowManager.SnapPreview` | A `div` that shows where a dragged window would land. Nothing is rendered while there is no drop target.                         |                                                                                                                                                                                                                                                                                                                   |
| `Window.Root`               | No element of its own. Registers a window and owns its open state.                                                               | `id`, `title`, `open`, `defaultOpen`, `onOpenChange`, `defaultPosition`, `defaultSize`, `minSize`, `maxSize`, `aspectRatio`, `alwaysOnTop`, `snap`, `draggable`, `resizable`, `closeOnEscape`, `keepMounted`, `forgetOnUnmount`, `initialFocus`, `finalFocus`, `onRectChange`, `onRectChangeEnd`, `onStageChange` |
| `Window.Trigger`            | A `button` that opens the window. It reports `aria-expanded`.                                                                    | `windowId` (outside a `Window.Root`), `action` (`"open"` or `"toggle"`)                                                                                                                                                                                                                                           |
| `Window.Frame`              | The window: a `div` with `role="dialog"`, rendered into the boundary.                                                            | `hideWhenMinimized`                                                                                                                                                                                                                                                                                               |
| `Window.Title`              | A `div` with the window's visible title. It names the dialog.                                                                    |                                                                                                                                                                                                                                                                                                                   |
| `Window.TitleBar`           | A focusable `div` that drags the window, moves and resizes it with the arrow keys, and maximizes or restores it on double click. | `keyboardStep`                                                                                                                                                                                                                                                                                                    |
| `Window.DragHandle`         | A `div` that drags the window, without the title bar's keys.                                                                     |                                                                                                                                                                                                                                                                                                                   |
| `Window.ResizeHandle`       | A `div` on one edge or corner that resizes the window.                                                                           | `direction`                                                                                                                                                                                                                                                                                                       |
| `Window.Close`              | A `button` that closes the window.                                                                                               |                                                                                                                                                                                                                                                                                                                   |
| `Window.Minimize`           | A `button` that minimizes the window.                                                                                            |                                                                                                                                                                                                                                                                                                                   |
| `Window.Maximize`           | A `button` that maximizes the window, or restores a maximized one.                                                               |                                                                                                                                                                                                                                                                                                                   |
| `Window.Snap`               | A `button` that puts the window in a half or a quarter of the area.                                                              | `zone`                                                                                                                                                                                                                                                                                                            |

A window from `Window.Root` starts closed, at a cascaded position, 480 by 320 pixels, with a minimum of 120 by 80. Positions and sizes are in CSS pixels or a percentage of the area, and a position can be `"center"`. A window is kept inside the area (`keepInBounds="full"`); with `"titlebar"` it may leave the area as long as its top-left `grabArea` stays on it.

Window ids must be unique within one manager. In development a second `Window.Root` with an id already in use throws. In production it logs an error and renders nothing until the first one unmounts.

`alwaysOnTop` keeps a window above all others without it. Such a window can cover the focused window completely, so consider where it sits.

A closed window's frame is removed from the page. `keepMounted` keeps it there, hidden, so its content keeps its state, such as a form being filled in.

### The `render` prop

A part can render another element or component. Pass an element, which gets the part's props merged in, or a function of the props and the window's state, and spread the props onto what you return:

```jsx
<Window.Title render={(props) => <h2 {...props} />}>Notes</Window.Title>
```

The props include the part's event handlers, its ARIA attributes, its data attributes and one merged ref. A component you pass has to hand its ref and props on to the element it renders; with React 18 it must forward its ref. The type of the props is `RenderProps`.

### Buttons and their names

`Window.Close`, `Window.Minimize`, `Window.Maximize`, `Window.Snap` and `Window.Trigger` are buttons. A button whose content has no letter or digit (an icon, "×") gets a default accessible name from `labels`. A button with words keeps its own text. For a single-letter glyph such as "X", pass `aria-label`.

## Hooks

Hooks work inside `WindowManager.Root`.

| Hook                 | Returns                                                                                                                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `useWindows()`       | Every registered window, in registration order, as `{ id, title, isOpen, isActive, stage }`. Use it for a taskbar.                                                                                                                                                                   |
| `useWindow(id?)`     | One window's state (`isOpen`, `isActive`, `isDragging`, `isResizing`, `stage`, `zone`, `rect`) and its actions (`open`, `close`, `toggle`, `minimize`, `maximize`, `restore`, `snap`, `moveBy`, `resizeBy` and more). Without an id it is the window of the enclosing `Window.Root`. |
| `useWindowManager()` | The manager itself, for everything that is not about one window: `open(id)`, `toggle(id)`, `tile(gap)`, `cascade()`, `getLayout()`, `setLayout(layout)`, `forget(id)`.                                                                                                               |

A taskbar is one button per window. `open(id)` also brings a minimized window back, so one click is enough. `activate(id)` does nothing for a minimized window, and `toggle(id)` closes a window that is shown.

<!-- example: examples/taskbar.tsx -->

```tsx
import { Window, WindowManager, useWindowManager, useWindows } from "react-floating-windows";

function Taskbar() {
  const manager = useWindowManager();
  const windows = useWindows();
  return (
    <nav aria-label="Windows" style={{ display: "flex", gap: 4 }}>
      {windows.map((win) => (
        <button
          key={win.id}
          type="button"
          aria-pressed={win.isActive}
          // open() also brings a minimized window back; activate() would not.
          onClick={() => (win.isActive ? manager.minimize(win.id) : manager.open(win.id))}
        >
          {win.title ?? win.id}
        </button>
      ))}
    </nav>
  );
}

function Panel({ id, title, x, y }: { id: string; title: string; x: number; y: number }) {
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen
      defaultPosition={{ x, y }}
      defaultSize={{ width: 240, height: 140 }}
    >
      <Window.Frame style={{ background: "Canvas", border: "1px solid" }}>
        <Window.TitleBar style={{ display: "flex", padding: "4px 16px" }}>
          <Window.Title style={{ flex: 1 }}>{title}</Window.Title>
          <Window.Minimize>–</Window.Minimize>
          <Window.Maximize>□</Window.Maximize>
          <Window.Close>×</Window.Close>
        </Window.TitleBar>
        <p>Nothing here yet.</p>
      </Window.Frame>
    </Window.Root>
  );
}

export default function Desktop() {
  return (
    <WindowManager.Root>
      <WindowManager.Boundary style={{ height: 420 }} />
      <Taskbar />
      <Panel id="notes" title="Notes" x={16} y={16} />
      <Panel id="files" title="Files" x={64} y={64} />
      <Panel id="tasks" title="Tasks" x={112} y={112} />
    </WindowManager.Root>
  );
}
```

`getWindow(state, id)` reads one window from the manager's `getSnapshot()`, and is safe for ids that come from data.

## Styling

The library ships no CSS. A window is placed with inline styles and a few CSS variables; everything else is yours.

**Data attributes.** Style with attribute selectors, as in `.window[data-active] { ... }`.

| Attribute                        | On                                                          | Present when, or its value                                             |
| -------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| `data-window`                    | `Window.Frame`                                              | Always. The window's id.                                               |
| `data-open`                      | Every part inside a window, and `Window.Trigger`            | The window is open.                                                    |
| `data-active`                    | Every part inside a window, and `Window.Trigger`            | The window is open and is the active one.                              |
| `data-topmost`                   | Every part inside a window                                  | The window is the last open one in the stacking order.                 |
| `data-dragging`, `data-resizing` | Every part inside a window, and the boundary or viewport    | A drag or a resize of the window is running.                           |
| `data-stage`                     | Every part inside a window                                  | `normal`, `minimized`, `maximized` or `snapped`.                       |
| `data-zone`                      | Every part inside a window, and `WindowManager.SnapPreview` | The zone a snapped window is in, or the drop target the preview shows. |
| `data-direction`                 | `Window.ResizeHandle`                                       | The handle's direction.                                                |
| `data-no-drag`                   | `Window.Close`, `Minimize`, `Maximize` and `Snap`           | Always. Keeps a press on the button from starting a drag.              |
| `data-window-surface`            | `WindowManager.Boundary` and `WindowManager.Viewport`       | Always.                                                                |

A `data-*` attribute you set yourself with one of these names is replaced by the library's.

**CSS variables.** The frame carries `--window-x`, `--window-y`, `--window-width` and `--window-height` (lengths in pixels) and `--window-z` (the stacking value). They change during a drag or a resize without a React render.

**Inline styles you cannot override.** A `style` prop cannot change these, and a stylesheet rule cannot beat an inline style:

- On the frame: `position`, `top`, `left`, `transform`, `width`, `height` and `z-index`, `visibility: hidden` until the window is placed, and `display: none` while it is minimized (unless `hideWhenMinimized={false}`) or closed with `keepMounted`. Move and resize a window through the manager, not through CSS.
- On resize handles: `position`, `touch-action` and the offsets and sizes that put them on an edge or a corner. A corner handle covers 12 pixels inside the frame's corner and 12 outside, so content there needs its own space: the examples pad the title bar.
- On the title bar and drag handles: `touch-action: none`.
- On `WindowManager.SnapPreview`: its position and size, `pointer-events: none` and `z-index`.

The frame's `box-sizing` and `pointer-events`, the boundary's `position: relative` and the resize handles' `cursor` are defaults that your styles can replace.

**The snap preview** is one element that moves between zones, so a CSS transition on `left`, `top`, `width` and `height` animates it. It is drawn below the dragged window and above the windows under it.

This stylesheet styles the window from the quick start, with a variant for a dark colour scheme, and keeps its motion inside `prefers-reduced-motion: no-preference`:

<!-- example: examples/styled.css -->

```css
.desk {
  height: 420px;
  overflow: hidden;
  background: #e9e9ec;
  border-radius: 8px;
}

.window {
  display: flex;
  flex-direction: column;
  color: #1d1d1f;
  background: #fff;
  border: 1px solid #c4c4c8;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
}

.window[data-active] {
  border-color: #8a8a90;
  box-shadow: 0 10px 28px rgb(0 0 0 / 0.22);
}

.window[data-stage="maximized"],
.window[data-stage="snapped"] {
  border-radius: 0;
}

.titlebar {
  display: flex;
  align-items: center;
  padding: 4px 6px 4px 12px;
  border-bottom: 1px solid #dcdce0;
  cursor: grab;
  user-select: none;
}

.titlebar[data-dragging] {
  cursor: grabbing;
}

.titlebar:focus-visible {
  outline: 2px solid #2f6fdb;
  outline-offset: -2px;
}

.title {
  flex: 1;
  font-weight: 600;
}

.close {
  width: 28px;
  height: 28px;
  padding: 0;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}

.close:hover {
  background: #e9e9ec;
}

.content {
  flex: 1;
  padding: 12px;
  overflow: auto;
}

.preview {
  background: rgb(47 111 219 / 0.15);
  border: 2px solid rgb(47 111 219 / 0.6);
  border-radius: 8px;
}

@media (prefers-color-scheme: dark) {
  .desk {
    background: #1c1c1e;
  }

  .window {
    color: #f2f2f7;
    background: #2c2c2e;
    border-color: #48484a;
  }

  .window[data-active] {
    border-color: #8e8e93;
    box-shadow: 0 10px 28px rgb(0 0 0 / 0.6);
  }

  .titlebar {
    border-bottom-color: #48484a;
  }

  .close:hover {
    background: #3a3a3c;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .window {
    transition:
      box-shadow 150ms ease-out,
      border-color 150ms ease-out;
  }

  .window[data-open] {
    animation: window-in 140ms ease-out;
  }

  .preview {
    transition:
      left 150ms ease-out,
      top 150ms ease-out,
      width 150ms ease-out,
      height 150ms ease-out;
  }
}

@keyframes window-in {
  from {
    opacity: 0;
    scale: 0.97;
  }
}
```

## Keyboard and accessibility

| Key                  | Where                                | What it does                                                                                               |
| -------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Tab                  | Anywhere                             | The title bar is in the tab order, so Tab reaches each window in turn.                                     |
| Arrow keys           | Title bar focused                    | Move the window by one step: `keyboardStep`, else the snap grid, else 16 pixels.                           |
| Shift and arrow keys | Title bar focused                    | Resize the window from its bottom right corner by one step. Right and Down grow it, Left and Up shrink it. |
| Enter                | Title bar focused                    | Maximize the window, or restore it. With any modifier held, including Shift, it does nothing.              |
| F6, Shift and F6     | Focus inside a window                | Move focus to the next window, or the previous one. `cycleKey` changes the key, `false` turns it off.      |
| Escape               | During a drag or a resize            | Cancel it and put the window back.                                                                         |
| Escape               | Inside a window with `closeOnEscape` | Close the window.                                                                                          |

Arrow keys do nothing to a maximized or a minimized window. A snapped window is freed from its zone by the first arrow key, as it is by a drag.

**Focus.**

- Opening a window, or activating it from code or with the cycle key, moves focus into it: to its frame, or to the element `initialFocus` names. A window that is open when the page loads does not take focus.
- Closing a window returns focus to the element that had it when the window opened, usually the trigger. Minimizing moves focus to the window that becomes active, else back to that element. `finalFocus` names another element.
- `initialFocus={false}` and `finalFocus={false}` turn the move off. Use `initialFocus={false}` for a window that opens from a timer or a notification, so that typing elsewhere is not interrupted. The cycle key still reaches such a window.
- A pointer press inside a window activates and raises it, and leaves focus where the browser puts it.

**What the library does for screen readers.** The frame has `role="dialog"` with `aria-modal="false"`, and it is named by `Window.Title` or, without one, by the `title` of `Window.Root`. The title bar is focusable and points at a help text that says how to move and resize the window. Resize handles are hidden from assistive technology. `Window.Trigger` reports `aria-expanded` and `aria-controls`; a minimized window counts as not shown. Moves and resizes from the keyboard are announced, and so are maximize, restore, minimize and snap when a button or the keyboard does them. The announcements use a polite live region that `WindowManager.Root` adds after mount.

**What you still provide.**

- A title for every window: a `Window.Title`, or `title` on `Window.Root`. Development warns about a window with no name.
- A name for a button that shows a single letter: `aria-label`.
- A visible focus style for the title bar. The library sets no styles, so `:focus-visible` is yours to write.
- Translations. `labels` on `WindowManager.Root` replaces every text the library shows or announces; keys you leave out keep their English default.
- A name for what you build around the windows, such as the taskbar's `nav`.
- Announcements for your own controls. The actions of the hooks, such as `moveBy` in the next example, move the window but announce nothing. Use `Window.Maximize` and `Window.Snap` where an announcement matters.

| Label                                | Default                                                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `close`                              | `Close`                                                                                                  |
| `minimize`                           | `Minimize`                                                                                               |
| `maximize`                           | `Maximize`                                                                                               |
| `restore`                            | `Restore`                                                                                                |
| `snap(zone)`                         | `Snap left`, `Snap top left`, and so on                                                                  |
| `titleBarHelp`                       | `Use the arrow keys to move the window, with Shift to resize it. Press Enter to maximize or restore it.` |
| `moved(rect)`                        | `Moved to 40, 40`                                                                                        |
| `resized(rect)`                      | `Resized to 300 by 200`                                                                                  |
| `maximized`, `restored`, `minimized` | `Maximized`, `Restored`, `Minimized`                                                                     |
| `snapped(zone)`                      | `Snapped to the left half`, `Snapped to the top left quarter`                                            |

A set of buttons for the window's own actions, for people who cannot drag, is built from `useWindow()`:

<!-- example: examples/keyboard-menu.tsx -->

```tsx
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
    ["Snap left", () => win.snap("left")],
    ["Snap right", () => win.snap("right")],
    [win.stage === "maximized" ? "Restore" : "Maximize", win.toggleMaximize],
  ];
  return (
    <div role="group" aria-label="Window actions" style={{ display: "flex", flexWrap: "wrap" }}>
      {actions.map(([label, run]) => (
        <button key={label} type="button" onClick={run}>
          {label}
        </button>
      ))}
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
```

## Snapping

Snapping is off until you turn it on with `snap` on `WindowManager.Root`. Each key you leave out keeps its default.

| Key         | Default | What it does                                                                     |
| ----------- | ------- | -------------------------------------------------------------------------------- |
| `edges`     | `false` | Snap to the edges of the area.                                                   |
| `windows`   | `false` | Snap to the edges of other open windows.                                         |
| `grid`      | `null`  | Snap to a grid of this many pixels when nothing else is near.                    |
| `zones`     | `false` | Offer drop targets when the pointer reaches an edge of the area, with a preview. |
| `threshold` | `12`    | How close, in pixels, an edge or the pointer must come to snap.                  |

With `zones`, releasing a window with the pointer at the left or right edge puts it in that half. Near the top or the bottom of that edge it goes in a quarter instead, and at the top edge it maximizes. The zones are `left`, `right`, `top-left`, `top-right`, `bottom-left` and `bottom-right`. Add `<WindowManager.SnapPreview />` to show the target while dragging. `snap` on a `Window.Root` changes the settings for that window, and `snap={false}` turns snapping off for it. `Window.Snap` and `snap(id, zone)` put a window in a zone without dragging.

## Saving the layout

`persist` saves the arrangement of every window under a key after each change, and restores it when the root mounts. What is saved is each window's open state, place, size, stage and stacking order, not what is inside it.

<!-- example: examples/persist.tsx -->

```tsx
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
```

`storage` is `localStorage` by default; pass any object with `getItem` and `setItem`. `version` is 1 by default, and a layout saved under another version is ignored. Storage that fails, such as a full or a blocked one, never breaks the manager. A new `key` while mounted switches to that key's saved layout, or to `defaultLayout` when it holds none; the arrangement under the old key stays there. `defaultLayout` is read once, when the store is first shown, and a store that has been used keeps its arrangement when the root mounts again.

A saved layout remembers windows that are not mounted, so a window that comes back finds its place. For windows whose ids come from data and may never return, such as one window per document, pass `forgetOnUnmount` to `Window.Root`, so that the saved layout does not grow with every id ever used. For entries left over from an earlier session, call `forget(id)` on the manager from `useWindowManager()`.

### Controlling the layout

To hold the layout in your own state, pass `layout` and `onLayoutChange`:

<!-- example: examples/controlled-layout.tsx -->

```tsx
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
```

- `layout` places the windows whenever its content changes. A new object with the same content does nothing. At mount it wins over a saved layout.
- `onLayoutChange` reports every committed change, including the ones the user makes, and never during a drag. A `layout` you passed in is not reported back, unless the manager had to adjust it (a window fitted into the area, say); then the adjusted layout is reported.
- A change the user makes is not undone when you pass the same layout again. To override it, pass a layout with different content.
- `parseLayout(value, version)` checks data that came from outside, such as JSON from your server. It returns a `Layout`, or `null` if anything in it is wrong.

## Server rendering and Next.js

The parts render on the server. A boundary and a trigger are in the server's HTML; windows register in an effect, so frames appear after hydration, and the first client render matches the server's output.

The package's entry file has no `"use client"` directive, and the files that hold the parts and the hooks do. So you can write `<WindowManager.Root>`, `<Window.Root>` and the other parts directly in a Server Component, as long as the props you give them are plain values. A function prop (`onLayoutChange`, a `render` function, a `className` function) or a hook (`useWindows()`) belongs in a component of yours that starts with `"use client"`. `parseLayout`, `createWindowManager` and `getWindow` imported from the main entry can be called on the server; the geometry helpers come from `react-floating-windows/core`.

## Using the core without React

`react-floating-windows/core` has no React import. It holds the window manager, `parseLayout`, the geometry helpers (`clampRect`, `resizeRect`, `snapMove`, `zoneRect`, `tileRects` and others) and the default values, for another renderer or for tests.

<!-- example: examples/core.ts -->

```ts
import { createWindowManager } from "react-floating-windows/core";

export default function core() {
  const manager = createWindowManager();
  manager.setBounds({ width: 800, height: 600 });
  manager.register({ id: "notes", open: true, size: { width: 300, height: 200 } });
  manager.subscribe(() => console.log(manager.getRect("notes")));
  manager.moveTo("notes", { x: 40, y: 40 });
}
```

How the two layers fit together is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Requirements

- React 18 or 19, with React DOM.
- ESM only: there is no CommonJS build.
- Node 22.18 or newer, for builds and server rendering.
- The tests run in Chromium, Firefox and WebKit.
- Size, minified and gzipped, React not included: the React entry is 21.03 kB and the core entry is 9.33 kB, as measured at the time of writing.

## Known limits

- A closing window has no exit transition yet: its frame is hidden at once.
- A window does not move between managers.
- Touch on iOS is tested through the WebKit engine in a browser, not on a device.

## Migrating from react-window-modals

Versions 0.x were published as `react-window-modals`, with a different API. [docs/MIGRATION.md](docs/MIGRATION.md) maps each old export to its replacement.

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup and the checks to run before a pull request.

## License

[MIT](LICENSE)

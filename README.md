<p align="center">
  <img src="docs/images/banner.webp" alt="react-floating-windows. Floating windows you style yourself. Three flat, colourful windows titled Throw me, Resize me and Snap me lie on a yellow mat." width="100%">
</p>

# react-floating-windows

Floating windows for React: draggable, resizable, snappable and usable from the keyboard, managed together. The parts have no styles of their own, and the window manager underneath works without React.

<p align="center">
  <a href="https://github.com/hazimalperata/react-floating-windows/actions/workflows/ci.yml"><img src="https://github.com/hazimalperata/react-floating-windows/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2b59ff?labelColor=141414" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/React-18%20%7C%2019-f0442e?labelColor=141414" alt="Works with React 18 and 19">
  <img src="https://img.shields.io/badge/TypeScript-types%20included-ffc83d?labelColor=141414" alt="Written in TypeScript, types included">
  <img src="https://img.shields.io/badge/dependencies-0-19a974?labelColor=141414" alt="No runtime dependencies">
</p>

<p align="center">
  <a href="https://hazimalperata.github.io/react-floating-windows/"><b>Documentation</b></a> ·
  <a href="https://hazimalperata.github.io/react-floating-windows/examples/">Examples</a> ·
  <a href="docs/MIGRATION.md">Migration guide</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <img src="docs/images/demo.webp" alt="A window is thrown across a yellow mat and bounces off the edge, another is resized from its corner, one is dragged to the left edge and lands as a half, and the last is moved with the arrow keys." width="640">
</p>

## What it does

- **Drag and resize.** Drag a window by its title bar and resize it from any of eight edges and corners. Mouse, touch and pen all work.
- **Keyboard.** Arrow keys on the title bar move a window, Shift and the arrow keys resize it, F6 moves between windows. Moves, resizes and stage changes are announced to screen readers.
- **Stages.** Minimize, maximize, restore and close. Windows stack, and a window can stay above all others.
- **Snapping.** Snap to the edges of the area, to other windows, to a grid, or into a half or a quarter of the area, with a preview while you drag. Snapped windows resize together when the line between them is dragged.
- **Motion.** Opening, closing, minimizing into a taskbar button and maximizing can be animated with your own CSS.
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

Every part that renders an element accepts the props of its element (`Window.Frame` sets its own `id`), plus `className` and `style` (each may be a function of the window's state) and `render` (see below). The state a function receives depends on the part. Every `Window.*` part gets `{ id, open, active, topmost, stage, zone, dragging, resizing }`. `WindowManager.Boundary` and `WindowManager.Viewport` get `{ dragging, resizing }`, and `WindowManager.SnapPreview` gets `{ zone }`.

| Part                        | What it renders                                                                                                                  | Main props                                                                                                                                                                                                                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WindowManager.Root`        | No element of its own. After mount it adds a visually hidden live region and the title bar's help text.                          | `snap`, `keepInBounds`, `grabArea`, `cascadeOffset`, `layout`, `defaultLayout`, `onLayoutChange`, `persist`, `cycleKey`, `labels`, `manager`                                                                                                                                                                      |
| `WindowManager.Boundary`    | A positioned `div` inside your page. Windows are placed in it and clipped by it; how far they may leave it is `keepInBounds`.    |                                                                                                                                                                                                                                                                                                                   |
| `WindowManager.Viewport`    | A `div` fixed over the whole viewport, rendered into `document.body` once mounted. Use it instead of a boundary.                 |                                                                                                                                                                                                                                                                                                                   |
| `WindowManager.SnapPreview` | A `div` that shows where a dragged window would land. Nothing is rendered while there is no drop target.                         |                                                                                                                                                                                                                                                                                                                   |
| `Window.Root`               | No element of its own. Registers a window and owns its open state.                                                               | `id`, `title`, `open`, `defaultOpen`, `onOpenChange`, `defaultPosition`, `defaultSize`, `minSize`, `maxSize`, `aspectRatio`, `alwaysOnTop`, `snap`, `draggable`, `resizable`, `closeOnEscape`, `keepMounted`, `forgetOnUnmount`, `initialFocus`, `finalFocus`, `onRectChange`, `onRectChangeEnd`, `onStageChange` |
| `Window.Trigger`            | A `button` that opens the window, and can close or minimize it. It reports `aria-expanded`.                                      | `windowId` (outside a `Window.Root`), `action` (`"open"`, `"toggle"` or `"toggle-minimize"`), `minimizeTarget`                                                                                                                                                                                                    |
| `Window.Frame`              | The window: a `div` with `role="dialog"`, rendered into the boundary.                                                            | `hideWhenMinimized`                                                                                                                                                                                                                                                                                               |
| `Window.Title`              | A `div` with the window's visible title. It names the dialog.                                                                    |                                                                                                                                                                                                                                                                                                                   |
| `Window.TitleBar`           | A focusable `div` that drags the window, moves and resizes it with the arrow keys, and maximizes or restores it on double click. | `keyboardStep`                                                                                                                                                                                                                                                                                                    |
| `Window.DragHandle`         | A `div` that drags the window, without the title bar's keys.                                                                     |                                                                                                                                                                                                                                                                                                                   |
| `Window.ResizeHandle`       | A `div` on one edge or corner that resizes the window.                                                                           | `direction`                                                                                                                                                                                                                                                                                                       |
| `Window.Close`              | A `button` that closes the window.                                                                                               |                                                                                                                                                                                                                                                                                                                   |
| `Window.Minimize`           | A `button` that minimizes the window.                                                                                            |                                                                                                                                                                                                                                                                                                                   |
| `Window.Maximize`           | A `button` that maximizes the window, or restores a maximized one.                                                               |                                                                                                                                                                                                                                                                                                                   |
| `Window.Snap`               | A `button` that puts the window in a half or a quarter of the area.                                                              | `zone`                                                                                                                                                                                                                                                                                                            |

What a click on `Window.Trigger` does depends on `action`. `"open"` (the default) opens the window, brings it back when it is minimized, and brings it forward when it is behind others. `"toggle"` also closes it when it is shown. `"toggle-minimize"` is what a taskbar button does: it also minimizes the window, when it is shown and the active one. Minimizing does not change the open state, so a controlled window is not asked.

Options of `Window.Root`, with their defaults:

- `open` and `onOpenChange` control the window from your state: `onOpenChange` is called when the window asks to open or close (a trigger, the close button, Escape, code), and the window changes only when you pass the new `open`. Without `open` the window manages itself; `defaultOpen` (default `false`) says whether it starts open.
- `draggable` and `resizable` default to `true`. With `resizable={false}` the resize handles are not rendered.
- `closeOnEscape` defaults to `false`.
- `minSize` defaults to 120 by 80. `maxSize` has no default and may hold `Infinity`. `aspectRatio` (width divided by height) has no default and is kept on every resize.
- `onRectChange` is called on every change of the window's rectangle, including each frame of a drag. Keep it cheap and do not set React state from it. `onRectChangeEnd` is called when a change is committed (the end of a gesture, a key press, a call). `onStageChange` is called with the new stage.

On `WindowManager.Root`, `cascadeOffset` (default 32) is the step in pixels between windows that have no position. The types the options use (`Layout`, `Rect`, `Stage`, `SnapZone`, `ResizeDirection`, `WindowInfo`, `UseWindowResult` and others) are exported from the main entry.

A window from `Window.Root` starts closed, at a cascaded position, 480 by 320 pixels, with a minimum of 120 by 80. Positions and sizes are in CSS pixels or a percentage of the area, and a position can be `"center"`. By default (`keepInBounds="titlebar"`) a window may leave the area on the left, right and bottom, as long as a `grabArea`-sized part of its top edge stays on it. It never goes above the top. With `keepInBounds="full"` it is kept entirely inside. `reveal()` on a window brings one that sticks out back inside; it acts on a window in the normal stage and not during its own gesture. The boundary clips what leaves it (`overflow: clip`, which its `style` can replace). A window dragged with the pointer keeps the point it was grabbed by on the area, so it can always be grabbed there again. If you move windows from code, make `grabArea` wider than the title bar's buttons.

Window ids must be unique within one manager. In development a second `Window.Root` with an id already in use throws. In production it logs an error and renders nothing until the first one unmounts.

`alwaysOnTop` keeps a window above all others without it. Such a window can cover the focused window completely, so consider where it sits.

A closed window's frame is removed from the page, after the animations on it finish (see [Motion](#motion)). `keepMounted` keeps it there, hidden, so its content keeps its state, such as a form being filled in.

### The `render` prop

A part can render another element or component. Pass an element, which gets the part's props merged in, or a function of the props and the window's state, and spread the props onto what you return:

<!-- snippet -->

```jsx
<Window.Title render={(props) => <h2 {...props} />}>Notes</Window.Title>
```

The props include the part's event handlers, its ARIA attributes, its data attributes and one merged ref. A component you pass has to hand its ref and props on to the element it renders; with React 18 it must forward its ref. The type of the props is `RenderProps`.

### Buttons and their names

`Window.Close`, `Window.Minimize`, `Window.Maximize` and `Window.Snap` are buttons. One whose content has no letter or digit (an icon, "×") gets a default accessible name from `labels`. A button with words keeps its own text. For a single-letter glyph such as "X", pass `aria-label`. `Window.Trigger` is a button too, but `labels` has no text for it and it never sets a name of its own: it is named by its content, so a trigger that shows only an icon needs an `aria-label`.

## Hooks

Hooks work inside `WindowManager.Root`.

| Hook                 | Returns                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useWindows()`       | Every registered window, in registration order, as `{ id, title, isOpen, isActive, stage }`. Use it for a taskbar.                                                                                                                                                                                                                          |
| `useWindow(id?)`     | One window's state (`isOpen`, `isActive`, `isDragging`, `isResizing`, `stage`, `zone`, `rect`) and its actions (`open`, `close`, `toggle`, `minimize`, `maximize`, `restore`, `snap`, `moveBy`, `resizeBy`, `reveal` and more). Without an id it is the window of the enclosing `Window.Root`.                                              |
| `useWindowManager()` | The manager itself, for everything that is not about one window: `open(id)`, `toggle(id)`, `tile(gap)`, `cascade()`, `getLayout()`, `setLayout(layout)`, `setZoneSplit(patch)`, `forget(id)`. `tile(gap)` splits the area into a grid for the open windows, with `gap` pixels between them; `cascade()` staircases them at their own sizes. |

A taskbar is one `Window.Trigger` per window. With `action="toggle-minimize"` it opens a closed window, brings back a minimized one, brings forward one that is behind, and minimizes the active one. With `minimizeTarget` it is also the place its window shrinks into and grows out of (see [Motion](#motion)). It has `data-open` and `data-active`, for the mark under the button. The look and the motion are in [`examples/taskbar.css`](examples/taskbar.css).

<!-- example: examples/taskbar.tsx -->

```tsx
import { Window, WindowManager, useWindows } from "react-floating-windows";
import "./taskbar.css";

function Taskbar() {
  const windows = useWindows();
  return (
    <nav aria-label="Windows" className="taskbar">
      {windows.map((win) => (
        // Opens its window, brings it forward when it is behind, and minimizes the active one.
        <Window.Trigger
          key={win.id}
          windowId={win.id}
          action="toggle-minimize"
          minimizeTarget
          className="taskbar-button"
        >
          {win.title ?? win.id}
        </Window.Trigger>
      ))}
    </nav>
  );
}

type PanelProps = { id: string; title: string; x: number; y: number; defaultOpen?: boolean };

function Panel({ id, title, x, y, defaultOpen = true }: PanelProps) {
  return (
    <Window.Root
      id={id}
      title={title}
      defaultOpen={defaultOpen}
      defaultPosition={{ x, y }}
      defaultSize={{ width: 240, height: 140 }}
    >
      <Window.Frame className="taskbar-window">
        <Window.TitleBar className="taskbar-titlebar">
          <Window.Title className="taskbar-title">{title}</Window.Title>
          <Window.Minimize>–</Window.Minimize>
          <Window.Maximize>□</Window.Maximize>
          <Window.Close>×</Window.Close>
        </Window.TitleBar>
        <p className="taskbar-content">Nothing here yet.</p>
      </Window.Frame>
    </Window.Root>
  );
}

export default function Desktop() {
  return (
    <WindowManager.Root snap={{ zones: true }}>
      <div className="taskbar-desktop">
        {/* The bar is outside the boundary: a maximized window stops above it, and one that is
            dragged down or shrinks into its button is cut off where the bar starts. */}
        <WindowManager.Boundary className="taskbar-area" />
        <Taskbar />
      </div>
      <Panel id="notes" title="Notes" x={16} y={16} />
      <Panel id="files" title="Files" x={44} y={72} />
      <Panel id="tasks" title="Tasks" x={72} y={128} defaultOpen={false} />
    </WindowManager.Root>
  );
}
```

The bar is outside the boundary and right below it, so a maximized or a snapped window stops above the bar. The boundary clips a window that is dragged down or shrinks into its button where the bar starts, which looks as if it goes behind the bar.

To drive windows from a button of your own, use the manager. `open(id)` also brings a minimized window back; `activate(id)` does nothing for a minimized window, and `toggle(id)` closes a window that is shown.

`getWindow(state, id)` reads one window from the manager's `getSnapshot()`, and is safe for ids that come from data.

### Your own manager

Pass a manager you made with `createWindowManager()` through `manager` when code outside the tree has to open, move or arrange windows, or when the windows have to survive the root unmounting, as on a route change. In the example, a button outside the root opens the window with `manager.open`.

<!-- example: examples/manager.tsx -->

```tsx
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
```

A root without `manager` makes its own store, and starts from `defaultLayout` (or the saved layout) every time it mounts. A store you pass in outlives the root and keeps its arrangement; `defaultLayout` applies to it only the first time a root shows it. The store keeps its own options: `keepInBounds`, `grabArea`, `snap` and `cascadeOffset` given to the root together with `manager` are ignored, and development warns. Give them to `createWindowManager()`, or call `setOptions()` on the store. `layout`, `onLayoutChange`, `persist`, `cycleKey` and `labels` work as before; with `persist`, the store's own layout version is used.

## Styling

The library ships no CSS. A window is placed with inline styles and a few CSS variables; everything else is yours.

**Data attributes.** Style with attribute selectors, as in `.window[data-active] { ... }`.

| Attribute                        | On                                                          | Present when, or its value                                               |
| -------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| `data-window`                    | `Window.Frame`                                              | Always. The window's id.                                                 |
| `data-open`                      | Every part inside a window, and `Window.Trigger`            | The window is open.                                                      |
| `data-active`                    | Every part inside a window, and `Window.Trigger`            | The window is open and is the active one.                                |
| `data-topmost`                   | Every part inside a window                                  | The window is the last open one in the stacking order.                   |
| `data-dragging`, `data-resizing` | Every part inside a window, and the boundary or viewport    | A drag or a resize of the window is running.                             |
| `data-stage`                     | Every part inside a window                                  | `normal`, `minimized`, `maximized` or `snapped`.                         |
| `data-zone`                      | Every part inside a window, and `WindowManager.SnapPreview` | The zone a snapped window is in, or the drop target the preview shows.   |
| `data-direction`                 | `Window.ResizeHandle`                                       | The handle's direction.                                                  |
| `data-no-drag`                   | `Window.Close`, `Minimize`, `Maximize` and `Snap`           | Always. Keeps a press on the button from starting a drag.                |
| `data-window-surface`            | `WindowManager.Boundary` and `WindowManager.Viewport`       | Always.                                                                  |
| `data-starting-style`            | `Window.Frame`                                              | The first frame after the window is shown again.                         |
| `data-enter`                     | `Window.Frame`                                              | With `data-starting-style`: `open` or `restore`.                         |
| `data-ending-style`              | `Window.Frame`                                              | The frame is closing or minimizing and is kept until its animations end. |
| `data-exit`                      | `Window.Frame`                                              | With `data-ending-style`: `close` or `minimize`.                         |

A `data-*` attribute you set yourself with one of these names is replaced by the library's.

**CSS variables.** The frame carries `--window-x`, `--window-y`, `--window-width` and `--window-height` (lengths in pixels) and `--window-z` (the stacking value). They change during a drag or a resize without a React render. With `minimizeTarget` on a `Window.Trigger` the frame also carries `--window-target-x` and `--window-target-y` (pixels) and `--window-target-scale-x` and `--window-target-scale-y` (unitless) while it exits by minimizing and in the starting style of a restore: the `translate` and `scale` that, with `transform-origin: 0 0`, put the window on its target (see [Motion](#motion)).

**Inline styles.** The library sets some styles inline. A stylesheet rule cannot beat an inline style (short of `!important`). The ones listed here the library applies last, so a `style` prop cannot change them either:

- On the frame: `position`, `top`, `left`, `transform`, `width`, `height` and `z-index`, `visibility: hidden` until the window is placed, `display: none` while it is minimized (unless `hideWhenMinimized={false}`) or closed with `keepMounted`, and `pointer-events: none` while it exits. Move and resize a window through the manager, not through CSS.
- On resize handles: `position`, `touch-action` and the offsets and sizes that put them on an edge or a corner. A corner handle covers 12 pixels inside the frame's corner and 12 outside, so content there needs its own space: the examples pad the title bar.
- On the title bar and drag handles: `touch-action: none`.
- On `WindowManager.SnapPreview`: its position and size, `pointer-events: none` and `z-index`.

A few inline styles are defaults, and the `style` prop replaces them (a stylesheet rule does not): the frame's `box-sizing` and `pointer-events`, the boundary's `position: relative` and `isolation`, the viewport's `position`, `inset`, `isolation` and `pointer-events: none`, and the resize handles' `cursor`.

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
  /* A corner resize handle covers 12px inside the frame: keep the buttons clear of it. */
  padding: 4px 14px 4px 12px;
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

## Motion

The library animates nothing. It keeps a frame on the page while it leaves and marks it, and it marks the first frame of a window that is shown again, so that your CSS can do the animating.

**Close and minimize.** A frame that closes or minimizes stays on the page with `data-ending-style` and `data-exit` (`close` or `minimize`) until the finite animations and transitions on the frame element itself have finished (not those of its content). At the latest it goes after the longest remaining time plus 50 ms. A frame with none goes at once, and so does every frame under `prefers-reduced-motion: reduce`, if your CSS animates only inside `no-preference`. Where the Web Animations API is missing (jsdom in unit tests, for example), an exit ends at once. While a frame exits it is `inert` and `aria-hidden="true"` and has `pointer-events: none`. Focus has already moved, and the store, `onOpenChange` and the layout already report the change. An exiting frame keeps the state it showed when it was last shown (its data attributes, its `className` and `style` callbacks, the parts inside it and its rectangle), and only `data-ending-style` and `data-exit` are added. Only the parts inside it see that frozen state; `useWindow()` called inside it still reads the live state. If the window is shown again during its exit, the frame stops exiting where it is and keeps its content, with no starting style. If it is closed while it minimizes, the exit becomes a close.

**Open and restore.** The first frame of a window that is shown again while its frame is mounted (opened or restored) has `data-starting-style` and `data-enter` (`open` or `restore`). Both go after that frame has been placed. Nothing gets a starting style at first sight: not at page load, not for a layout applied before mount, not for a window that registers already open. Compared with `@starting-style`, it tells an open from a restore (`data-enter`), it waits until the frame is placed, and it works in browsers without `@starting-style`.

**Maximize, restore and snap.** The frame's position and size are inline styles that change at once. Transition `transform`, `width` and `height` on the frame to animate them, and turn the transitions off while the surface has `data-dragging` or `data-resizing`, so that a drag or a resize follows the pointer, also for the snapped windows that follow a line.

**Minimizing into a button.** Give the `Window.Trigger` that belongs to the window `minimizeTarget`. During a minimize exit, and in the starting style of a restore, the frame then carries `--window-target-x` and `--window-target-y` (pixels) and `--window-target-scale-x` and `--window-target-scale-y` (unitless numbers): the `translate` and `scale` that, with `transform-origin: 0 0`, put the window on its target. They are measured once per exit or entry. When several triggers have `minimizeTarget`, the one that mounted last wins. A trigger that is hidden or not connected is skipped. If no trigger is usable, the variables are not set, so give each `var()` a fallback. The frame is clipped by its boundary, so a target outside the boundary is reached out of sight. With a bar right below the boundary that looks like going behind the bar, as in the taskbar under [Hooks](#hooks). To see the window all the way, put the target inside the surface, as the example here does, or use `WindowManager.Viewport`.

Keep the motion inside `@media (prefers-reduced-motion: no-preference)`. This example fades a window in and out, shrinks it into its button in a row of buttons, and animates a maximize:

<!-- example: examples/motion.tsx -->

```tsx
import { Window, WindowManager } from "react-floating-windows";
import "./motion.css";

function Panel({
  id,
  title,
  x,
  y,
  size,
}: {
  id: string;
  title: string;
  x: number;
  y: number;
  size?: { width: number; height: number };
}) {
  return (
    <Window.Root id={id} title={title} defaultOpen defaultPosition={{ x, y }} defaultSize={size}>
      {/* The window minimizes into this button and comes back out of it. */}
      <Window.Trigger minimizeTarget className="dock-button">
        {title}
      </Window.Trigger>
      <Window.Frame className="motion-window">
        <Window.TitleBar className="motion-titlebar">
          <Window.Title className="motion-title">{title}</Window.Title>
          <Window.Minimize>–</Window.Minimize>
          <Window.Maximize>□</Window.Maximize>
          <Window.Close>×</Window.Close>
        </Window.TitleBar>
        <p className="motion-content">Open, close, minimize and maximize this window.</p>
      </Window.Frame>
    </Window.Root>
  );
}

export default function MotionDesk() {
  return (
    <WindowManager.Root snap={{ zones: true }}>
      {/* The dock is inside the boundary, which clips the frames: a window shrinking into a
          button outside it would be cut off on its way. */}
      <WindowManager.Boundary className="motion-desk">
        <nav aria-label="Dock" className="dock">
          <Panel id="notes" title="Notes" x={24} y={24} />
          <Panel id="files" title="Files" x={300} y={48} size={{ width: 240, height: 150 }} />
        </nav>
      </WindowManager.Boundary>
    </WindowManager.Root>
  );
}
```

<!-- example: examples/motion.css -->

```css
.motion-desk {
  height: 360px;
  overflow: hidden;
  background: #e9e9ec;
  border-radius: 8px;
}

/* The buttons sit in the desk's bottom corner, above every window. */
.dock {
  position: absolute;
  inset: auto auto 6px 6px;
  z-index: 1000;
  display: flex;
  gap: 4px;
}

.dock-button {
  padding: 2px 12px;
  background: #fff;
  border: 1px solid #c4c4c8;
  border-radius: 6px;
}

.motion-window {
  transform-origin: 0 0;
  background: #fff;
  border: 1px solid #c4c4c8;
  border-radius: 8px;
}

.motion-titlebar {
  display: flex;
  padding: 4px 16px;
}

.motion-title {
  flex: 1;
}

.motion-content {
  margin: 0;
  padding: 8px 16px;
}

@media (prefers-reduced-motion: no-preference) {
  .motion-window {
    transition:
      transform 200ms ease,
      width 200ms ease,
      height 200ms ease,
      translate 200ms ease,
      scale 200ms ease,
      opacity 200ms ease;
  }

  /* A drag or a resize follows the pointer, also for the snapped windows that follow a line. */
  .motion-desk[data-dragging] .motion-window,
  .motion-desk[data-resizing] .motion-window {
    transition: none;
  }

  .motion-window[data-starting-style][data-enter="open"],
  .motion-window[data-ending-style][data-exit="close"] {
    opacity: 0;
    translate: 0 12px;
  }

  .motion-window[data-starting-style][data-enter="restore"],
  .motion-window[data-ending-style][data-exit="minimize"] {
    opacity: 0;
    translate: var(--window-target-x, 0px) var(--window-target-y, 48px);
    scale: var(--window-target-scale-x, 1) var(--window-target-scale-y, 1);
  }
}
```

The `transform`, `width` and `height` transitions of this example also animate keyboard moves and resizes and the changes a resized boundary makes, and a `width` or `height` transition lays the content out again on every frame. Drop those properties from the transition if you do not want that.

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

Arrow keys do nothing to a maximized or a minimized window. A snapped window is freed from its zone by an arrow key, as it is by a drag. The exception is Shift and an arrow key, which resize a snapped window as they do any window: Shift and Right make it wider and Shift and Left narrower, whichever side its line is on, and the window stays snapped. On a quarter, Shift and Down make it taller and Shift and Up shorter in the same way, moving the line of its side; on a half, Shift and Up or Down free the window (see [Snapping](#snapping)).

**Focus.**

- Opening a window, or activating it from code or with the cycle key, moves focus into it: to its frame, or to the element `initialFocus` names. A window that is open when the page loads does not take focus.
- Closing a window that holds focus returns it to the element that had focus when the window opened, usually the trigger. Minimizing a window that holds focus moves it to the window that becomes active, else back to that element. `finalFocus` names another element.
- `initialFocus={false}` and `finalFocus={false}` turn the move off. Use `initialFocus={false}` for a window that opens from a timer or a notification, so that typing elsewhere is not interrupted. The cycle key still reaches such a window.
- A pointer press inside a window activates and raises it, and leaves focus where the browser puts it.

**What the library does for screen readers.** The frame has `role="dialog"` with `aria-modal="false"`, and it is named by `Window.Title` or, without one, by the `title` of `Window.Root`. The title bar is focusable and points at a help text that says how to move and resize the window. Resize handles are hidden from assistive technology. `Window.Trigger` reports `aria-expanded` and `aria-controls`; a minimized window counts as not shown. Moves and resizes from the keyboard are announced, and so are maximize, restore, minimize and snap when a button or the keyboard does them. The announcements use a polite live region that `WindowManager.Root` adds after mount.

**What you still provide.**

- A title for every window: a `Window.Title`, or `title` on `Window.Root`. Development warns about a window with no name.
- A name for a button that shows a single letter: `aria-label`.
- A name for a `Window.Trigger` that shows only an icon: `aria-label`.
- A visible focus style for the title bar. The library sets no styles, so `:focus-visible` is yours to write.
- Translations. `labels` on `WindowManager.Root` replaces every text the library shows or announces; keys you leave out keep their English default.
- A name for what you build around the windows, such as the taskbar's `nav`.
- Announcements for your own controls. The actions of the hooks (`moveBy`, `snap`, `toggleMaximize` and the rest) move the window but announce nothing. `Window.Maximize`, `Window.Minimize` and `Window.Snap` announce what they did, and the title bar's keys announce moves and resizes.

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
| `snapped(zone)`                      | `Snapped to the left side`, `Snapped to the top left corner`                                             |

A set of buttons for the window's own actions, for people who cannot drag, is built from `useWindow()` for moving and resizing, and from `Window.Snap` and `Window.Maximize` for the actions that announce themselves:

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
  ];
  return (
    <div role="group" aria-label="Window actions" style={{ display: "flex", flexWrap: "wrap" }}>
      {actions.map(([label, run]) => (
        <button key={label} type="button" onClick={run}>
          {label}
        </button>
      ))}
      {/* These parts announce what they did to screen readers; the hook's actions do not. */}
      <Window.Snap zone="left">Snap left</Window.Snap>
      <Window.Snap zone="right">Snap right</Window.Snap>
      <Window.Maximize>{win.stage === "maximized" ? "Restore" : "Maximize"}</Window.Maximize>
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

Snapping while you drag is off until you turn it on with `snap` on `WindowManager.Root`; resizing snapped windows together is on. Each key you leave out keeps its default.

| Key            | Default | What it does                                                                     |
| -------------- | ------- | -------------------------------------------------------------------------------- |
| `edges`        | `false` | Snap to the edges of the area.                                                   |
| `windows`      | `false` | Snap to the edges of other open windows.                                         |
| `grid`         | `null`  | Snap to a grid of this many pixels when nothing else is near.                    |
| `zones`        | `false` | Offer drop targets when the pointer reaches an edge of the area, with a preview. |
| `threshold`    | `12`    | How close, in pixels, an edge or the pointer must come to snap.                  |
| `linkedResize` | `true`  | Resizing a snapped window at a zone line moves the line.                         |

With `zones`, releasing a window with the pointer at the left or right edge puts it in that half. Near the top or the bottom of that edge it goes in a quarter instead, and at the top edge it maximizes. The zones are `left`, `right`, `top-left`, `top-right`, `bottom-left` and `bottom-right`. Add `<WindowManager.SnapPreview />` to show the target while dragging. `snap` on a `Window.Root` changes the settings for that window, and `snap={false}` turns snapping off for it. `Window.Snap` and `snap(id, zone)` put a window in a zone without dragging.

The zones are cut by three lines: a vertical one, `x`, and one horizontal line on each side of it, `yLeft` and `yRight`, for the quarters. Each is a fraction of the area, and all three start at one half. With `linkedResize`, dragging a snapped window's edge on a line moves that line, and every snapped window on it follows in the same frame, so two halves, or a half and two quarters, stay side by side. The window stays snapped. An edge on the border of the area, or an edge that is not on a line, frees the window as before, and `linkedResize: false` frees it at every edge, as does `snap={false}` on the window you resize. The other snapped windows on the line still follow, also when their own `snap` is `false`. The line is held by the size limits of the windows on it, and it snaps to the middle within `threshold`. Escape puts everything back. Shift and an arrow key move the same lines from the keyboard, without the snap to the middle. The space that is left is where the next snap goes, and the preview shows it: with the left half at 60%, a window dropped on the right edge takes the other 40%. A line goes back to the middle when a window enters a zone on it, by a drop, `snap(id, zone)` or `Window.Snap`, and no other open window that is snapped or minimized from snapped is on that line; a closed window does not hold a line. `setZoneSplit(patch)` is for one-off changes from code, a preset or a reset button. A side with no window holds the line at the default minimum size (120 by 80), values that are not between 0 and 1 are ignored, and it ends a running gesture when it changes something.

## Saving the layout

`persist` saves the arrangement of every window under a key after each change, and restores it when the root mounts. What is saved is each window's open state, place, size, stage and stacking order, not what is inside it. It also holds the three zone lines, as `zoneSplit`. A layout saved without it loads with the lines in the middle, and a `zoneSplit` that is not three numbers between 0 and 1 makes the layout invalid.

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

`storage` is `localStorage` by default; pass any object with `getItem` and `setItem`. `version` is 1 by default, and a layout saved under another version is ignored. Storage that fails, such as a full or a blocked one, never breaks the manager. A new `key` while mounted switches to that key's saved layout, or to `defaultLayout` when it holds none; the arrangement under the old key stays there. `defaultLayout` is where a store starts. A root that makes its own store starts from it, or from the saved layout, each time it mounts; a store passed through `manager` keeps its arrangement across mounts, and `defaultLayout` applies to it only the first time (see [Your own manager](#your-own-manager)).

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

The package's entry file has no `"use client"` directive, and the files that hold the parts and the hooks do. So you can write `<WindowManager.Root>`, `<Window.Root>` and the other parts directly in a Server Component, as long as the props you give them are plain values. A function cannot cross from a Server Component to a client one, so these belong in a component of yours that starts with `"use client"`: `onOpenChange`, `onLayoutChange`, `onRectChange`, `onRectChangeEnd` and `onStageChange`; a `render`, `className` or `style` function; `labels` with a function in it (`snap`, `moved`, `resized` or `snapped`, which a translation usually has); `initialFocus` and `finalFocus` as a function or a ref; `persist` with a `storage`; and `manager`. So do the hooks, such as `useWindows()`. `parseLayout`, `createWindowManager` and `getWindow` imported from the main entry can be called on the server; the geometry helpers come from `react-floating-windows/core`.

## Using the core without React

`react-floating-windows/core` has no React import. It holds the window manager, `parseLayout`, the geometry helpers (`clampRect`, `resizeRect`, `snapMove`, `zoneRect`, `tileRects` and others) and the default values, such as `DEFAULT_ZONE_SPLIT`. `zoneRect(zone, bounds, split)` takes the three lines as its third argument. `landingRect(state, id, zone)` is the rectangle a window would land in if it entered a zone now, which is what another renderer draws as the snap preview: it is not the zone's own rectangle when a line is not in the middle.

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
- Node 22.18 or newer (the `engines` field of the package).
- The tests run in Chromium, Firefox and WebKit.
- Size, minified and gzipped, React not included: the React entry is 24.28 kB, and that includes the core; the core entry on its own is 11.09 kB. Measured at the time of writing.

## Known limits

- A window does not move between managers.
- Touch on iOS is tested through the WebKit engine in a browser, not on a device.

## Migrating from react-window-modals

Versions 0.x were published as `react-window-modals`, with a different API. [docs/MIGRATION.md](docs/MIGRATION.md) maps each old export to its replacement.

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup and the checks to run before a pull request.

## License

[MIT](LICENSE)

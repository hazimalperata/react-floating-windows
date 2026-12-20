# Migrating from react-window-modals (0.x)

Versions 0.x of this package were published as `react-window-modals`. 1.0 is published as `react-floating-windows` and its API is new: nothing carries over by name, so this guide maps what you used to what replaces it.

One plain fact about 0.x: the 0.2.0 entry did not export `WindowManagerProvider`, although the 0.x README imported it from the package. Code written from that README did not work against the published package, and 1.0 does not try to stay compatible with it.

## What changed and why

- The state of all windows lives in one store, so the manager knows every window: their order, which one is active, what is maximized, and what to save. In 0.x each window kept its own state.
- Dragging and resizing no longer render React on every move. The frame follows the pointer through CSS variables.
- The parts are unstyled and compose: `Window.Frame`, `Window.TitleBar`, `Window.ResizeHandle`, `Window.Close` and so on. You write the markup and the styles; the parts supply behavior and ARIA.
- Keyboard moves and resizes, focus handling, announcements for screen readers, minimize, maximize, snap zones, tile and cascade are built in, and so are saving and restoring a layout.
- The package is ESM only, supports React 18 and 19, and needs Node 22.18 or newer.

## Install

```sh
npm uninstall react-window-modals
npm install react-floating-windows
```

Then change the import specifier from `"react-window-modals"` to `"react-floating-windows"` and rewrite the code as below.

## What replaces what

| 0.x                                                         | 1.0                                                                                                                                                                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `WindowManagerProvider` (documented, not exported by 0.2.0) | `WindowManager.Root`, with one surface inside it: `WindowManager.Boundary` or `WindowManager.Viewport`.                                                                                                                                          |
| `WindowProvider`                                            | `Window.Root`. Its props are in the next table.                                                                                                                                                                                                  |
| `WindowWrapper`                                             | `Window.Frame`, inside `Window.Root`. It renders into the surface.                                                                                                                                                                               |
| `useDraggableWindow`                                        | `Window.TitleBar` or `Window.DragHandle`, which handle pointer, touch and (for the title bar) keyboard.                                                                                                                                          |
| `useResizableWindow(direction)`                             | `Window.ResizeHandle` with a `direction` prop.                                                                                                                                                                                                   |
| `WindowDirections`                                          | The strings themselves: `"top"`, `"top-right"`, `"right"`, `"bottom-right"`, `"bottom"`, `"bottom-left"`, `"left"`, `"top-left"` (type `ResizeDirection`). The 0.x constant had `"top_right"` for the top right corner; it is `"top-right"` now. |
| `WindowRefType` and the `ref` of `WindowProvider`           | `useWindow(id?)`: `open`, `close`, `toggle`, `minimize`, `maximize`, `restore` and more, as functions on its result (type `UseWindowResult`). `bringToFront()` is `activate()`. To open a window from a button, use `Window.Trigger`.            |
| `WindowConstrain`                                           | No single type. Its fields became props: see the next table.                                                                                                                                                                                     |
| `WindowResizeDirection`                                     | `ResizeDirection`                                                                                                                                                                                                                                |
| `WindowPosition`                                            | `Point`                                                                                                                                                                                                                                          |
| `WindowPositionInitialValue`                                | `PositionValue`                                                                                                                                                                                                                                  |
| `InitialWindowPosition`                                     | `{ x: PositionValue; y: PositionValue }`, the type of the `defaultPosition` prop.                                                                                                                                                                |
| `WindowSize`                                                | `Size`                                                                                                                                                                                                                                           |
| `WindowSizeInitialValue`                                    | `Length`                                                                                                                                                                                                                                         |
| `InitialWindowSize`                                         | `{ width: Length; height: Length }`, the type of the `defaultSize` prop.                                                                                                                                                                         |

The props of `WindowProvider`:

| 0.x prop                                                   | 1.0                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                       | `id` on `Window.Root`. It is also the key of the window in a saved layout.                                                                                                                                                                                                                                                                                                                                                         |
| `initialOpen`                                              | `defaultOpen`, or `open` with `onOpenChange` to control it.                                                                                                                                                                                                                                                                                                                                                                        |
| `initialPosition`                                          | `defaultPosition`. A percentage is written `"50%"`; the `"%50"` form is gone. `"center"` still works.                                                                                                                                                                                                                                                                                                                              |
| `initialSize`                                              | `defaultSize`. Percentages are of the surface, where 0.x used the window of the browser.                                                                                                                                                                                                                                                                                                                                           |
| `constrain.minWidth`, `minHeight`, `maxWidth`, `maxHeight` | `minSize` and `maxSize`, each `{ width, height }`. A window is now at least 120 by 80 unless you set `minSize`.                                                                                                                                                                                                                                                                                                                    |
| `constrain.minX`, `minY`, `maxX`, `maxY`                   | No per-window equivalent. The surface is the boundary: size `WindowManager.Boundary`, or use `Viewport`. `keepInBounds="titlebar"`, the default, lets a window leave the surface on the left, right and bottom as long as a `grabArea`-sized part of its top edge stays on it (windows are not pulled back in when the surface gets smaller, and `reveal(id)` brings one back), and `keepInBounds="full"` keeps the window inside. |
| `constrain.snap` with `edges`, `gridSize`, `threshold`     | `snap` on `WindowManager.Root` (for all windows) or on `Window.Root` (for one; `false` turns it off), with `edges`, `grid` and `threshold`. It also has `windows` and `zones`. Edges are those of the surface.                                                                                                                                                                                                                     |
| `persist` with `key` and `storage`                         | `persist` on `WindowManager.Root`, with `key`, `storage` and `version`. One key now holds the layout of all windows. The three keys per window that 0.x wrote (`<key>-open`, `<key>-size`, `<key>-pos`) are not read.                                                                                                                                                                                                              |
| `onPositionChange`, `onSizeChange`                         | `onRectChangeEnd(rect)` on `Window.Root`, called when a move or resize is committed. `onRectChange` is called on every frame of a gesture, so keep it cheap.                                                                                                                                                                                                                                                                       |
| `className`, `style`                                       | On `Window.Frame`, and on the other parts. `className` and `style` can be functions of the window's state.                                                                                                                                                                                                                                                                                                                         |
| `scaleMultiplier`                                          | Nothing to pass: a scaled ancestor is measured when a gesture starts.                                                                                                                                                                                                                                                                                                                                                              |
| `activateOnMouseEnter`                                     | No equivalent. A window becomes active when it is pressed or focused.                                                                                                                                                                                                                                                                                                                                                              |
| `updateSizeWithContent`                                    | No equivalent. See below.                                                                                                                                                                                                                                                                                                                                                                                                          |

## Before and after

One draggable, resizable window, as the 0.x README showed it. Note that `WindowManagerProvider`, imported here as the README did, was not exported by 0.2.0, so this code did not run against the published package:

<!-- legacy -->

```jsx
import { useRef } from "react";
import {
  WindowManagerProvider,
  WindowProvider,
  WindowWrapper,
  useDraggableWindow,
  useResizableWindow,
} from "react-window-modals";

function Header() {
  const { onMouseDown, onTouchStart } = useDraggableWindow();
  return (
    <div onMouseDown={onMouseDown} onTouchStart={onTouchStart} style={{ cursor: "move" }}>
      Notes
    </div>
  );
}

function RightEdge() {
  const { onResizeStart } = useResizableWindow("right");
  return (
    <span
      onMouseDown={onResizeStart}
      onTouchStart={onResizeStart}
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 4, cursor: "e-resize" }}
    />
  );
}

export default function App() {
  const windowRef = useRef(null);
  return (
    <WindowManagerProvider>
      <button onClick={() => windowRef.current?.open()}>Open notes</button>
      <WindowProvider
        id="notes"
        ref={windowRef}
        initialPosition={{ x: 100, y: 100 }}
        initialSize={{ width: 280, height: 180 }}
      >
        <WindowWrapper style={{ border: "1px solid", background: "white" }}>
          <Header />
          <p>Call the printer before noon.</p>
          <RightEdge />
        </WindowWrapper>
      </WindowProvider>
    </WindowManagerProvider>
  );
}
```

And in 1.0:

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

The differences you will meet first: the windows live inside a surface you place (`WindowManager.Boundary`); the button that opens a window is `Window.Trigger`, not a ref call; a window has a title bar part and a title part; each edge and corner you want is a `Window.ResizeHandle`. The [README](../README.md) goes through each part, and `examples/` has runnable files for the rest: a taskbar, a saved layout, a controlled layout, your own manager, styling, and the keyboard.

## No equivalent: sizing a window to its content

0.x could resize a window to fit its content (`updateSizeWithContent`). 1.0 has no such option: a window has a size of its own, set with `defaultSize`, by the user, or from code. If you need a window that fits its content, measure the content in your own component and call `resizeTo({ width, height })` from `useWindow()`. The store keeps the result inside the window's size limits and the surface. `activateOnMouseEnter` has no equivalent either.

## Requirements

- React 18 or 19, with React DOM. 0.x asked for React 18 or newer.
- ESM only. 0.x shipped both ESM and CommonJS; 1.0 has no CommonJS build, so it is loaded with `import`. See [the decision record](adr/0003-esm-only.md).
- Node 22.18 or newer, as the `engines` field says. npm warns on an older Node when it installs the package.

# Architecture

Two layers in one package. The core (`src/core`, the `react-floating-windows/core` entry) holds all the state and all the geometry and knows nothing about React or the DOM. The React layer (`src/react`, the main entry `src/index.ts`) draws the windows and turns pointer and keyboard input into calls on the core.

```
react-floating-windows/core            src/core         no React, no DOM
  geometry/    clamp, resize, snap, zones, arrange      pure functions
  store.ts     createWindowManager(): windows, order, focus, stages, layout
  gesture.ts   the one running drag or resize
  layout.ts    reading and writing a saved arrangement
react-floating-windows                 src/react        React 18 and 19
  WindowManager.*   Root, Boundary, Viewport, SnapPreview
  Window.*          Root, Trigger, Frame, Title, TitleBar, DragHandle, ResizeHandle, buttons
  hooks             useWindowManager, useWindow, useWindows

pointer event -> useGesture -> handle.update(point)      once per animation frame
   -> gesture works out the live rectangle -> store.getRect(id) and rectangle listeners
   -> Window.Frame writes --window-x, --window-y, --window-width, --window-height

store snapshot -> state listeners -> useSyncExternalStore -> React renders
   (the snapshot changes on every action that changes something, and in a gesture only at its start, at its end,
    when a maximized or snapped window is torn off and when the drop target changes)
```

## The store and its listeners

`createWindowManager(options)` returns a `WindowManagerStore`: `getSnapshot()` and the actions (`open`, `close`, `moveBy`, `snap`, `tile`, `setLayout` and the rest; the full list is in `src/core/manager-types.ts`). A snapshot is never changed: an action builds a new one and keeps every part that did not change. An action that changes nothing keeps the same snapshot and notifies nobody (`tests/core/invariants.test.ts` checks both). An unknown id does nothing.

There are two kinds of listener, both in `src/core/emitter.ts`:

- `subscribe(listener)` is called once after each change, with no argument; read `getSnapshot()` inside it. React reads the store through these (`src/react/useStoreSelector.ts`).
- `subscribeRect(id, listener)` is called with the live rectangle of one window each time it changes, before the state listeners run. The frame uses it to write to the DOM.

A listener may call actions, and may throw: the others still run, the action returns normally, and the first error is rethrown outside the call so that the host reports it.

## What a gesture does

`beginGesture(id, kind, pointer)` returns a handle with `update(point)`, `commit()` and `cancel()`, or `null` if the window cannot be dragged right now. At the start the store reads what a frame needs (bounds, size limits, snapping, the rectangles of the other windows) and keeps it, reading it again only when an action changes one of them. `update` computes a rectangle with `snapMove` or `resizeRect` and `clampRect`, stores it as the window's live rectangle and calls the rectangle listeners. It does not replace the snapshot, so `getSnapshot().windows[id].rect` stays the committed rectangle until `commit()`. A snapped window's rectangle is `zoneRect(zone, bounds, zoneSplit)`, where `zoneSplit` (three fractions, in the state) holds the lines between the zones. A linked resize, a resize of a snapped window at a zone line, is a gesture that moves live rectangles of every snapped window on the line and changes the snapshot only at its start and at its end ([0008](adr/0008-movable-zone-lines.md)). Drop targets (snap zones) are the exception: when the target changes, `gesture.dropTarget` is in a new snapshot, and the snap preview renders from it.

React does not render during a gesture because nothing the gesture does on a pointer move goes through React. `useGesture` (`src/react/window/useGesture.ts`) collects pointer events and calls `update` once per animation frame. `Window.Frame` (`src/react/window/WindowFrame.tsx`) is styled with `transform: translate3d(var(--window-x), var(--window-y), 0)` and `width: var(--window-width)`, and its rectangle listener writes the four variables onto the element with `style.setProperty`. React's `style` prop never holds the numbers, so a render cannot overwrite them. `--window-z` is the exception: it follows the stacking order, so React renders it, and it changes only when the order does. The rule is tested in `tests/react/gesture.test.tsx` ("a React state update per pointer move would show"), which counts React commits between the first and last frame of a drag. Do not set React state from `onRectChange`; it runs on every frame.

## The surface and its coordinates

Every frame of one manager is portaled into one surface: `WindowManager.Boundary` (an element in the page, `position: relative`, `overflow: clip` as a default its `style` can replace) or `WindowManager.Viewport` (a fixed layer over the viewport, portaled to `document.body`). `src/react/manager/Surface.tsx` measures it with `clientWidth` and `clientHeight` in a layout effect and again from a `ResizeObserver` (and `visualViewport` for the viewport) and calls `store.setBounds`. Until the bounds are measured a window is `placed: false`, its frame is `visibility: hidden` and geometry actions ignore it.

All rectangles are in CSS pixels from the top-left corner of the surface's padding box. If an ancestor is scaled, `useGesture` measures the ratio of `getBoundingClientRect().width` to `offsetWidth` when the press happens and divides pointer positions by it, so the window follows the pointer in its own pixels.

`keepInBounds` is `"titlebar"` (the default: a window may leave on the left, right and bottom as long as a `grabArea`-sized part, 64 by 32 by default, of its top edge stays inside, and never above the top; a window dragged with the pointer also keeps the point it was grabbed by on the surface, which `update` in `src/core/gesture.ts` ensures by clamping the pointer) or `"full"` (the whole window stays inside). `reveal(id)` brings a normal window that sticks out fully back in. `minSize`, `maxSize` and `aspectRatio` limit a resize. `clampRect` in `src/core/geometry/clamp.ts` applies the mode and the limits.

## Order, focus and stages

`order` lists the window ids back to front, and windows with `alwaysOnTop` come after all others (`raise` in `src/core/transitions.ts`). `activeId` is an open window that is not minimized; when the active one closes or minimizes, `settleActive` gives the role to the topmost candidate. A frame's `--window-z` is its place in the order times two, and the snap preview takes the odd value just below the dragged window (`previewZ` in `SnapPreview.tsx`).

A window is in one of four stages: `normal`, `minimized`, `maximized` or `snapped`. A maximized or snapped window keeps `restoreRect`, a minimized one keeps `prevStage`. "Shown" means open and not minimized, and `toggle` and `Window.Trigger` use that meaning.

DOM focus is only the React layer's business. The store's `activeId` says which window is active; `useWindowFocus` (`src/react/window/useWindowFocus.ts`) moves focus into a window that becomes active and back out when it closes or minimizes, and `initialFocus` and `finalFocus` on `Window.Root` are the only switches. The core has no notion of DOM focus.

## Exit and entry transitions

A window that closes or minimizes can animate out, and one that is shown again can animate in. The pieces are all in the React layer ([0009](adr/0009-exit-transitions-in-the-react-layer.md)).

- **Presence is per frame.** `src/react/window/presence.ts` keeps a frame mounted while it exits and decides when it goes. `WindowFrame.tsx` shows it with `data-ending-style`, `data-exit` and `data-starting-style`, `data-enter`.
- **The core does not change.** The store reports a closed or minimized window at once; the frame outlives the state it shows. An exiting frame renders from the state of its last shown commit.
- **The wait reads the CSS.** At the start of an exit the frame's finite animations and transitions are read once with `getAnimations()`, and a timer of the longest remaining time plus 50 ms ends the exit if they do not.
- **Two renders per exit or entry, and none in between.** The first marks the frame and the second removes the mark or the frame; nothing renders while the animation runs. `minimizeTarget.ts` measures a trigger once per exit or entry and writes the target variables on the frame.

## Layout and persistence

`getLayout()` returns `{ version, windows, order, activeId, zoneSplit }`, ready for JSON, and `setLayout()` reads one (`parseLayout` validates it entry by entry). The store also remembers windows that are not mounted, by id, so a window that mounts again returns to its place; `forget(id)` drops one. `WindowManager.Root` connects this to the page in `src/react/manager/layoutSync.ts`: a controlled `layout`, `onLayoutChange`, `defaultLayout` and `persist`. That file touches storage and calls the store only in effects, store listeners and microtasks, never during render, and it reports nothing while a gesture runs.

## Server rendering

Nothing reads `window`, `document` or storage during render. Creating a store is pure. Layout effects go through `useIsomorphicLayoutEffect`. `Window.Frame` renders nothing until its window is registered and the surface exists, and both happen in effects, so the server output has no frames. The live region is rendered only after mount (`Announcer.tsx`), and `Viewport` reads `document.body` through `useSyncExternalStore` with a server snapshot of `null`. `tests/ssr` renders the parts and the examples on the server. How a Server Component can use the parts is in [0006](adr/0006-unbundled-build-with-a-client-boundary.md).

## Accessibility

- The frame is `role="dialog"` with `aria-modal="false"`, named by `Window.Title`, or by the root's `title` (`WindowFrame.tsx`).
- `Window.TitleBar` is focusable. Arrow keys move the window, Shift with an arrow resizes it, Enter maximizes or restores it (`WindowDragHandle.tsx`). The frame handles the cycle key (F6 by default) and, with `closeOnEscape`, Escape.
- Moves, resizes and stage changes made from the keyboard or a button are announced through a polite live region (`Announcer.tsx`, `announceStage.ts`).
- Every text a user can see or hear is in `labels` (`src/react/labels.ts`).
- The tests are `tests/react/keyboard.test.tsx` and `tests/react/a11y.test.tsx` (axe-core), in real browsers.

## Decisions

The reasons behind the larger choices are in [docs/adr](adr): [the split into core and React layer](adr/0001-core-and-react-split.md), [direct DOM writes during gestures](adr/0002-direct-dom-writes-during-gestures.md), [ESM only](adr/0003-esm-only.md), [one portaled surface](adr/0004-one-portaled-surface.md), [releases from a tag](adr/0005-releases-from-a-tag.md), [the unbundled build](adr/0006-unbundled-build-with-a-client-boundary.md), [the site generated from the README](adr/0007-the-site-is-generated-from-the-readme.md), [movable zone lines](adr/0008-movable-zone-lines.md) and [exit transitions in the React layer](adr/0009-exit-transitions-in-the-react-layer.md).

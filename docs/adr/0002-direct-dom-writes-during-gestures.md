# 2. Gestures write CSS variables from a store listener

Status: accepted, 2026-12-20

## Context

Dragging and resizing must follow the pointer at the display's frame rate, with many windows on the page, and must not make the page's components render on every move. Version 0.x set React state on every animation frame of a drag, which re-rendered the window and everything inside it.

## Decision

- During a gesture the store keeps the live rectangle of the dragged window beside the snapshot, not in it. `getRect(id)` and `subscribeRect(id, listener)` give the live rectangle; `getSnapshot()` keeps the committed one until the gesture ends.
- `Window.Frame` is styled with `transform: translate3d(var(--window-x), var(--window-y), 0)`, `width: var(--window-width)`, `height: var(--window-height)` and `z-index: var(--window-z)`. Its rectangle listener writes `--window-x`, `--window-y`, `--window-width` and `--window-height` onto the element with `style.setProperty` (`writeRect` in `src/react/window/WindowFrame.tsx`). React's `style` prop never contains those numbers, so a render cannot overwrite them.
- `useGesture` (`src/react/window/useGesture.ts`) passes the pointer to the store once per animation frame. The store commits the final rectangle once, when the gesture ends, and notifies state listeners then.
- `--window-z` follows the stacking order, which is state, so React writes it. It changes when the order changes, never per frame.

## Alternatives

| Option                                                | Why not                                                                                                                 |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| React state on every pointer move (0.x)               | Renders the window, its content and every subscriber on each frame; the cost grows with what is inside the window.      |
| `top` and `left`                                      | The browser has to lay out the page again for each move; a transform does not.                                          |
| A transform written by React through the `style` prop | React would hold the numbers, so every move is a render, and a render for another reason could write back an old value. |
| An animation library                                  | Adds a dependency, and the library would own the element's styles. Writing four variables takes a few lines.            |

## Consequences

- No React render during a gesture is a rule, and a test checks it: `tests/react/gesture.test.tsx` counts React commits between the first and the last frame of a drag ("a React state update per pointer move would show"). The snapshot does change when a gesture starts and ends, when a maximized or snapped window is torn off, and when the drop target changes; those are the renders a gesture causes.
- `--window-x`, `--window-y`, `--window-width`, `--window-height` and `--window-z` are public styling surface. Users can read them in their own CSS, so renaming one is a breaking change.
- The positioning properties (`position`, `top`, `left`, `transform`, `width`, `height`, `z-index`) are applied after the user's `style`, so a user's style cannot undo them.
- `onRectChange` on `Window.Root` runs on every frame of a gesture. It must stay cheap and must not set React state; `onRectChangeEnd` reports committed changes only.
- `useWindow().rect` and `getLayout()` give the committed rectangle. During a gesture the live one is on the frame's variables and from `getRect`.
- A programmatic geometry action (`moveTo`, `resizeBy`, `setRect` and the like) on a window in the middle of its own gesture is ignored, so that it cannot fight the pointer.

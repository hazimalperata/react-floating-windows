# 4. Every frame of one manager is portaled into one surface

Status: accepted, 2026-12-20

## Context

Windows share one coordinate space. Dragging, clamping, snapping to the edges and to other windows, maximizing, tiling and saved layouts all need the same origin and the same size to work against. A `Window.Root` can also be declared anywhere under `WindowManager.Root`, for instance next to the button that opens it, so where a window is declared says nothing about where it appears.

## Decision

- A `WindowManager.Root` has exactly one surface: `WindowManager.Boundary`, an element in the page that the user styles and sizes, or `WindowManager.Viewport`, a fixed layer over the whole viewport rendered into `document.body`.
- `Window.Frame` renders through `createPortal` into that surface (`src/react/window/WindowFrame.tsx`). `WindowManager.SnapPreview` does the same.
- The surface measures itself and tells the store its size (`setBounds`). The store has one `bounds`, and every rectangle is in the coordinates of the surface.
- A second surface under the same root throws in development. In production the second one is ignored (`setSurface` in `src/react/manager/WindowManagerRoot.tsx`).

## Alternatives

| Option                                                | Why not                                                                                                                                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render each frame where its `Window.Root` is declared | Frames would sit in different containers, with different stacking contexts, clipping and coordinate origins. The store could not give them one coordinate space.                  |
| A portal per window to `document.body`                | There would be no shared boundary to keep windows in, and no surface to scale or clip. `Boundary` could not exist.                                                                |
| Several surfaces per manager                          | Every window would need to know its surface, and snapping, tiling and layouts would have to work across surfaces with different sizes. Two desktops on one page are two managers. |

## Consequences

- One `WindowManager.Boundary` or `WindowManager.Viewport` per manager.
- A frame is not a DOM child of the component that declares it. What follows the DOM follows the surface: CSS inheritance and native event bubbling (a `pointerdown` listener on the declaring component's element never sees events from the frame). What follows the React tree follows the component that declares it: context, and React's own event bubbling (an `onKeyDown` on a component that wraps `Window.Root` receives keys pressed in the frame). The code relies on both: `Window.Frame` ignores a key whose DOM target belongs to another window's frame, which is how a nested manager's keys are told apart (`onKeyDown` in `WindowFrame.tsx`), and `isOnControl` in `useGesture.ts` handles a target that reached a handle through a React portal.
- The surface element exists only after mount, so frames appear in a second pass that React runs before the browser paints, and the server output contains no frames.
- A window does not move between managers: its id is registered with one store.
- The surfaces have `isolation: isolate`, so the `--window-z` values of the frames stay inside the surface and do not compete with the rest of the page.

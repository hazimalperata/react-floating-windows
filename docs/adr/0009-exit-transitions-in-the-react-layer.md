# 9. Exit transitions in the React layer

Status: accepted, 2026-12-21

## Context

A window that closes or minimizes disappeared in the same frame: the store changed, the frame was removed or hidden, and nothing could animate it. People expect a window to fade out when it closes and to shrink into its taskbar button when it minimizes, and to come back out of that button. Maximizing, restoring and snapping already change only the frame's rectangle, so a CSS transition on `transform`, `width` and `height` animates them.

The frame has to stay on the page while it leaves, and something has to say when it may go. The core knows nothing about time or about the DOM (rule 1), and the store, `onOpenChange`, the layout, the focus and every taskbar built on `useWindows` must keep reporting the change at once.

## Decision

- **A frame stays mounted while it exits, and the React layer decides when it goes.** When a window closes or minimizes, its frame carries `data-ending-style` and `data-exit` (`close` or `minimize`) until the finite animations and transitions on the frame element itself have finished, read once with `getAnimations()`. A timer of the longest remaining time plus 50 ms ends the exit at the latest. A frame with nothing to wait for goes at once, which is also what reduced motion gives when the CSS animates only inside `no-preference`. The logic is `src/react/window/presence.ts`.
- **The core is unchanged.** The store reports the window as closed or minimized at once. While the frame exits it is `inert`, `aria-hidden="true"` and `pointer-events: none`, it keeps the state and the rectangle of its last shown commit, and a window shown again during its exit stops exiting where it is. Closed during a minimize exit, it becomes a close.
- **A window that is shown again has a starting style.** Its first placed frame carries `data-starting-style` and `data-enter` (`open` or `restore`), then loses them, so a CSS transition has something to run from. This covers a frame that stays mounted and a restore, which `@starting-style` does not.
- **A trigger can be the minimize target.** `minimizeTarget` on `Window.Trigger` makes the frame carry `--window-target-x`, `--window-target-y`, `--window-target-scale-x` and `--window-target-scale-y`: the `translate` and `scale` that, with `transform-origin: 0 0`, put the window on the trigger. They are measured once per exit or entry (`src/react/window/minimizeTarget.ts`).
- **The attribute names are Base UI's** (`data-starting-style`, `data-ending-style`), which people already know.

## Alternatives

| Option                                                                             | Why not                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CSS only: `transition-behavior: allow-discrete` on `display` and `@starting-style` | A closed frame is unmounted, which CSS cannot delay; a frame kept mounted is only toggled with `display`; and there is no minimize target. Firefox's support for transitioning `display` has open reports (Mozilla bugs 1882408 and 1834877; not re-verified for this decision), although `transition-behavior: allow-discrete` is listed as Baseline since Firefox 129. |
| An exiting stage in the core (`"closing"`, `"minimizing"`)                         | The core would have to know about time and animations, and every consumer of the state (layout, focus, `onOpenChange`, the taskbar) would see a half-closed window.                                                                                                                                                                                                      |
| A callback API (`onExitComplete`, an `exitDuration` prop)                          | A duration in JavaScript duplicates the CSS and drifts from it. `getAnimations()` reads the truth from the CSS itself.                                                                                                                                                                                                                                                   |

## Consequences

- One exit costs one `getAnimations()` read, one timer and two renders of one frame, whatever the number of windows. Ten or a hundred windows closing at once are that many independent waits.
- Code that queries `[data-window]` right after a close sees the exiting frame until it goes.
- A JavaScript animation must show in `getAnimations()` (the Web Animations API does), otherwise the frame goes at once. A script animation must be started on the frame with the Web Animations API before the exit's layout effect reads the list, for example from a `store.subscribe` listener (it runs before React commits) or from a layout effect inside the frame.
- An exiting stage in the core would replace this. It is the larger change, and nothing in this decision stands in its way.

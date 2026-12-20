# 8. Movable zone lines

Status: accepted, 2026-12-20

## Context

People expect two windows snapped side by side to resize together when the line between them is dragged, as they do on a desktop. Until now, resizing a snapped window freed it from its zone and left its neighbour where it was. A snapped window's rectangle is derived from its zone: `zoneRect(zone, bounds)` gives halves and quarters at exactly one half, and `fitRect` recomputes it whenever the area changes.

The library is for windows that float free, so this must not turn it into a docking library. It also has to keep the rules that a drag never renders React state per pointer move ([ADR 0002](0002-direct-dom-writes-during-gestures.md)) and that an action that changes nothing does not notify.

## Decision

- **The lines between the zones are state.** `WindowManagerState.zoneSplit` holds three fractions of the area, each above 0 and below 1: `x`, the vertical line, and `yLeft` and `yRight`, the horizontal line on each side of it. All three start at one half. A snapped window's rectangle stays a pure function, now of the zone, the bounds and the lines: `zoneRect(zone, bounds, split)`.
- **Resizing a snapped window at a zone line moves the line.** The window stays snapped, and every snapped window on that line follows in the same frame. A gesture does this through live rectangles, as a drag does, and changes the snapshot only at its start and its end. An edge that is not on a line frees the window as before. `snap.linkedResize` (default `true`) turns it off. `resizeBy` moves the same lines, so Shift and the arrow keys do too, without the snap to the middle and without Escape; a height change on a half frees the window.
- **The line is limited, and it snaps to the middle.** The windows on it hold it within their minimum and maximum sizes, and it snaps to the middle within `snap.threshold`. A line that is already outside its range can only move towards it.
- **A later snap takes the space that is left.** The snap preview shows the rectangle the window will land in. A line goes back to the middle when a window enters a zone on it and no other open window that is snapped or minimized from snapped is on that line. A closed window does not hold a line: closing is how a window is put away, and it is fitted under the lines again when it reopens. Nothing else moves a line back, so a layout that sets the lines keeps them.
- **The lines are part of the layout.** `zoneSplit` is the last key of a saved layout. It is optional when reading, so layouts saved without it load with the lines in the middle, and invalid when present and wrong. `setZoneSplit(patch)` moves lines from code.

## Alternatives

| Option                                               | Why not                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Find the windows that touch when the resize starts   | No new state, but a snapped rectangle comes from its zone, so after the first linked resize the windows would be plain windows that happen to touch. They would stop following the area when it resizes, a later snap would ignore them, and windows that touch by accident would be linked. It also needs a tolerance. |
| A stored group of windows that were snapped together | Predictable, but it is a new relation that every action has to keep consistent and that has to be saved. It still has no answer for where a later snap goes.                                                                                                                                                            |
| A split tree for snapped windows                     | Linked resizing comes free with it, but it is a second model beside free rectangles and a far larger change. It is the docking product this library decided not to be.                                                                                                                                                  |

## Consequences

- The cost is three numbers, whatever the number of windows. With ten or a hundred times more windows, a frame of a linked resize is one pass over the snapped ones, and the rest of the state is not touched.
- Windows stay snapped, so they keep following the area, T shapes need no extra rule (the vertical line touches every zone, a horizontal line the two quarters of its side), and there is no tolerance and no relation between windows to keep consistent.
- The model describes the six zones only. A custom zone set (thirds, a zone editor) would replace it.
- `zoneRect` took a third argument, the lines, and the layout has one more key.
- The drop targets do not move with the lines: a corner of the edge of the area still means a quarter.
- A separate divider element between snapped windows can be added later on top of `setZoneSplit`.

# Changelog

Notable changes to react-floating-windows. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

Versions 0.x were published as `react-window-modals`.

## [Unreleased]

## [1.0.0-rc.4] - 2026-12-21

### Added

- A closing or minimizing frame stays on the page, with `data-ending-style` and `data-exit` (`close` or `minimize`), until the animations and transitions on it have finished, so that CSS can animate the exit. It is inert and hidden from assistive technology meanwhile, and it goes at once when nothing animates.
- `data-starting-style` and `data-enter` (`open` or `restore`) on the first frame of a window that is shown again, for CSS to animate from.
- `minimizeTarget` on `Window.Trigger`, with the frame variables `--window-target-x`, `--window-target-y`, `--window-target-scale-x` and `--window-target-scale-y`, for a window that minimizes into its button and comes back out of it.
- `action="toggle-minimize"` on `Window.Trigger`: a taskbar button. It opens a window, brings a minimized one back and one that is behind forward, and minimizes the active one.
- `examples/taskbar.tsx` is a desktop with a bar under it: the buttons mark the open and the active window, and windows minimize into them.

### Changed

- The frame's rectangle variables are written only while the window is shown, and once more when it is shown again.
- A closed or minimized window's frame now stays in the DOM until the animations on it finish, so code that queries `[data-window]` right after a close still finds it. Any finite animation running on the frame at that moment holds it, for example an open animation that is still running when the window is closed.

## [1.0.0-rc.3] - 2026-12-21

### Added

- `reveal(id)` on the store and on `useWindow` brings a window that sticks out of the area fully back in.
- `snap.linkedResize` (default `true`): resizing a snapped window at a line between zones moves the line, and the snapped windows on it follow.
- `setZoneSplit(patch)` moves the lines from code. The lines are `zoneSplit` in the state and in the saved layout. The `ZoneSplit` type and `DEFAULT_ZONE_SPLIT` come from `react-floating-windows/core`.
- `landingRect(state, id, zone)` from `react-floating-windows/core` is the rectangle a window would land in if it entered a zone now, for a renderer of your own that draws the snap preview.

### Changed

- `keepInBounds` defaults to `"titlebar"`: a window may leave the area on the left, right and bottom as long as a `grabArea`-sized part of its top edge stays on it, and it never goes above the top. Windows are no longer pulled back in or shrunk when the area gets smaller. A layout saved on a larger area can come back partly outside it. `keepInBounds="full"` restores the old behavior, and `reveal(id)` brings one window back.
- `WindowManager.Boundary` clips what leaves it (`overflow: clip`, which `style` replaces), so a window outside it no longer grows the page.
- A window dragged with the pointer keeps the point it was grabbed by on the surface, so it can always be grabbed there again.
- `tile()` keeps every window on the surface in both modes.
- The announcement of a snap says "side" and "corner" where it said "half" and "quarter", because the lines are not always in the middle.
- Resizing a snapped window at a zone line keeps it snapped and moves its neighbors. Set `snap.linkedResize: false` for the old behavior.
- A later snap fills the space that is left between the lines, and the snap preview shows it.
- `zoneRect` takes the lines as a third argument, which is required: pass `DEFAULT_ZONE_SPLIT` for the result it gave before.
- `WindowManagerState.zoneSplit` and `SnapOptions.linkedResize` are required in the types, and the store has two more methods, `reveal` and `setZoneSplit`. States, options and test doubles of the store that you build by hand need them.

## [1.0.0-rc.2] - 2026-12-20

### Changed

- This is the first version published from GitHub Actions, with provenance. The code is the same as in 1.0.0-rc.1.

## 1.0.0-rc.1 - 2026-12-20

### Added

- Unstyled compound parts: `WindowManager.Root`, `Boundary`, `Viewport` and `SnapPreview`, and `Window.Root`, `Trigger`, `Frame`, `Title`, `TitleBar`, `DragHandle`, `ResizeHandle`, `Close`, `Minimize`, `Maximize` and `Snap`. They render plain elements, and each takes a `render` prop to render your own.
- Dragging a window by its handle, and resizing it from eight handles.
- Moving and resizing with the keyboard.
- Minimize, maximize and restore.
- Snap zones with a preview while you drag, snapping to the edges of the surface and of other windows, and a snap grid.
- Stacking order, windows that stay on top, and a key (F6 by default) that moves focus between windows.
- Focus moves into a window when it opens and returns when it closes or minimizes; `initialFocus` and `finalFocus` change or turn this off.
- Announcements for screen readers of moves, resizes, maximize, restore, minimize and snap, with texts you can translate through `labels`.
- Layouts you can save, restore and control: `defaultLayout`, `layout` and `onLayoutChange`, `persist` to keep the arrangement in storage, and `forgetOnUnmount` and `forget` to drop a window's saved entry.
- `tile` and `cascade` to arrange the open windows.
- Hooks: `useWindow`, `useWindows` and `useWindowManager`.
- A core entry, `react-floating-windows/core`, that works without a framework: `createWindowManager`, `parseLayout` and the geometry helpers.
- Server rendering, and use of the parts from Server Components.
- Support for React 18 and 19.
- The documentation and live examples have a site: https://hazimalperata.github.io/react-floating-windows/.

### Changed

- The package is now named `react-floating-windows`.
- The package is ESM only, and needs Node 22.18 or later.
- The React peer dependency is now React 18 or 19.
- The API is new and does not match 0.x. See the [migration guide](https://github.com/hazimalperata/react-floating-windows/blob/main/docs/MIGRATION.md) for how to move over.

### Removed

- The components `WindowProvider` and `WindowWrapper`.
- The hooks `useDraggableWindow` and `useResizableWindow`.
- The exports `WindowDirections` and the types `WindowRefType`, `WindowConstrain`, `WindowResizeDirection`, `WindowPosition`, `WindowPositionInitialValue`, `InitialWindowPosition`, `WindowSize`, `WindowSizeInitialValue` and `InitialWindowSize`.

[Unreleased]: https://github.com/hazimalperata/react-floating-windows/compare/v1.0.0-rc.4...HEAD
[1.0.0-rc.4]: https://github.com/hazimalperata/react-floating-windows/releases/tag/v1.0.0-rc.4
[1.0.0-rc.3]: https://github.com/hazimalperata/react-floating-windows/releases/tag/v1.0.0-rc.3
[1.0.0-rc.2]: https://github.com/hazimalperata/react-floating-windows/releases/tag/v1.0.0-rc.2

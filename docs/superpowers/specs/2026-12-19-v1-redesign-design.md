# v1 redesign: design

Date: 2026-12-19. Status: draft, waiting for the maintainer's approval.

`<package>` stands for the npm name throughout. It is `react-floating-windows`, decided on 2026-12-20 (see the end for what the rename touches).

## Intent

Give React developers one small tool for desktop-like floating windows inside a page: several windows that can be moved, resized, stacked, focused, snapped, minimized, maximized and restored, with the layout saved between visits. The library supplies behaviour and accessibility. The developer supplies every pixel of the look.

Why a rewrite and not a repair:

- The published 0.2.0 cannot be used. `WindowProvider` needs `WindowManagerProvider`, and the package does not export it.
- The README documents things that do not exist (`useWindowState`) or do nothing (`minimize()`).
- The manager does not know which windows exist, so it cannot arrange, cycle, list or save them. That is the part no competitor does well, so it has to be the centre of the design.
- Every pointer move goes through React state. Windows crash on the server because the first render reads `window` and `localStorage`. There are no tests.

About 120 downloads a month and a broken latest version mean a breaking change costs nobody anything.

## Where it sits

The closest competitor is the `floating-panel` in Ark UI / Zag (checked 2026-12-19, Zag 1.49.5). It handles one panel well: position, size, min and max, grid snapping, minimize and maximize, a remembered rectangle. It has no window registry, no arrangement, no snapping to other windows or to screen zones, and no saved layout across windows. react-rnd and react-draggable move a single box. dockview does docked layouts, and its floating groups cannot be maximized.

So v1 competes on the layer above a single window: the manager.

## Goals

1. A window manager that knows every window: order, focus, stage, geometry.
2. Moving and resizing that stay smooth with many windows open, on mouse, touch and pen.
3. Everything that can be done by dragging can also be done from the keyboard and by a single click or tap (WCAG 2.2: 2.1.1 and 2.5.7).
4. Safe on the server: importing and rendering it in Next.js App Router or any SSR setup never throws and never causes a hydration warning.
5. Windows are never lost: when the boundary shrinks they are brought back inside.
6. A layout that can be saved, restored and passed around as plain JSON.
7. Zero runtime dependencies, tree-shakeable, small. A size budget is enforced in CI.
8. A repository that is as easy to trust and contribute to as `lonesome`: tests, CI, a release that publishes itself, a changelog a person wrote, an architecture note, decision records, a guide for coding agents.

## Non-goals

- Docking, tabs and tiling panes. That is dockview's ground.
- Modal dialogs, focus traps, backdrops. Use a dialog library. The docs show how to put one next to this.
- A theme or a stylesheet. The docs carry copy-and-paste styled examples.
- Adapters for other frameworks. The core is framework-free so one could be written later, but only React ships.
- Per-window controlled geometry (`position` and `size` as controlled props that the parent re-renders on every frame). It fights the fast path. Controlled `open`, a controlled layout at the manager, change callbacks and imperative methods cover the real uses.
- Backwards compatibility with 0.x. A migration guide maps old names to new ones.

## Anti-goals

These would make v1 a failure even if it works:

- A re-render of React components on every pointer move.
- A feature that works with the mouse only.
- Any visual style a consumer has to fight or override, beyond the few layout properties a part needs in order to function.
- An API where the README and the code disagree. Every example in the docs is compiled and run in CI.
- A dependency added to save an afternoon.

## Constraints

- Free tools and services only. Nothing that needs a card.
- React `^18 || ^19` as a peer. CI runs the browser tests against both.
- TypeScript stays on 6.0.x. TypeScript 7 is `latest` on npm, but typescript-eslint 8.76 supports `<6.1.0` (checked 2026-12-19). Dependabot must not raise it.
- Node `>=22.18` for development (tsdown and npm trusted publishing need it).
- English everywhere in the repository.
- Text a consumer's end user could see (ARIA labels, announcements) must be overridable, with English defaults.

## Approaches

| Approach | Trade-off | Verdict |
| --- | --- | --- |
| Repair the 0.2 code: context and `useState` per window | Least work. The manager still cannot see its windows, moves still re-render, the layout cannot be saved. | Rejected |
| Wrap Zag's `floating-panel` machine and add a manager on top | Single-window mechanics for free. Adds a dependency, and its module-global panel stack would compete with our own ordering. Its open bugs (focus does not raise, panels lost off-screen) are in the area we most need to control. | Rejected |
| A core with adapters for many frameworks | Wide reach. Too much surface for one maintainer, and React users gain nothing. | Rejected |
| **Our own framework-free core and a thin React layer of compound parts** | Most work. Zero dependencies, logic that can be tested without a browser, direct DOM writes during gestures, and full control over the manager layer. | **Chosen** |

The maintainer handed over the how, so this choice is the author's call.

## Architecture

Two layers, one package, two entry points.

```
<package>/core     pure TypeScript, no React, no DOM types beyond plain numbers
  geometry/        clamp, resize, snap, zones, cascade, tile      pure functions
  store            createWindowManager(): registry, order, focus, stage, layout
<package>          React 18/19 layer ("use client")
  WindowManager.*  Root, Boundary, Viewport, SnapPreview
  Window.*         Root, Trigger, Frame, TitleBar, Title, DragHandle,
                   ResizeHandle, Close, Minimize, Maximize, Snap
  hooks            useWindowManager, useWindow, useWindows
```

### Core

`createWindowManager(options)` returns a store with `subscribe`, `getSnapshot` and actions. State is plain data that survives `JSON.stringify`:

```ts
type Rect = { x: number; y: number; width: number; height: number }; // relative to the surface, in CSS px
type Stage = "normal" | "minimized" | "maximized" | "snapped";
type WindowState = {
  id: string;
  open: boolean;
  rect: Rect;
  stage: Stage;
  zone?: SnapZone;      // when stage is "snapped"
  restoreRect?: Rect;   // where "restore" returns to
  alwaysOnTop: boolean;
};
type ManagerState = {
  windows: Record<string, WindowState>;
  order: string[];      // back to front; z-index is derived from the position in this list
  activeId: string | null;
  bounds: { width: number; height: number };
};
```

The plans refine this shape (registration order, the running gesture, whether a window has been placed yet). Order is a list, not a counter that grows forever. `alwaysOnTop` windows form a second band above the rest.

Actions: `register`, `unregister`, `open`, `close`, `toggle`, `activate`, `moveTo`, `moveBy`, `resizeTo`, `resizeBy`, `setRect`, `minimize`, `maximize`, `restore`, `snap(zone)`, `cascade`, `tile`, `activateNext`, `activatePrevious`, `setBounds`, `getLayout`, `setLayout`.

Geometry is a set of pure functions that take rectangles and return rectangles: clamping to bounds, resizing from one of eight directions under min, max and aspect-ratio limits, snapping to the bounds' edges, to a grid and to the edges of other windows, the snap zones (halves, quarters, full), cascade and tile. They are tested in Node, without a browser.

Two kinds of listeners:

- **State listeners** fire when something React renders has changed: open, stage, active window, order, a gesture starting or ending, a committed rectangle.
- **Geometry listeners**, one set per window, fire on every rectangle change including each frame of a gesture. Only the window's frame element subscribes, and it writes CSS variables. React is not involved.

### Rendering and the fast path

`Window.Frame` renders with a static style that refers to variables:

```
position: absolute; top: 0; left: 0;
transform: translate3d(var(--window-x), var(--window-y), 0);
width: var(--window-width); height: var(--window-height);
z-index: var(--window-z);
```

The frame sets `--window-x`, `--window-y`, `--window-width` and `--window-height` (with `px` units) on its own element from the geometry listener, at most once per animation frame. Because React's style prop never contains the numbers, a re-render cannot overwrite them. Consumers can use the same variables in their own CSS.

`--window-z` is different: it follows the order, which is state, so React renders it. It changes when a window is activated, never per frame.

The live rectangle of a gesture is kept beside the snapshot, not in it. `getSnapshot()`, `getLayout()` and `useWindow().rect` return the committed rectangle; `getRect(id)` and the geometry listeners give the live one. Keyboard steps and commands commit each time. A programmatic geometry call on a window that is in the middle of a gesture is ignored.

At the start of a gesture the layer caches the bounds, the rectangles of the other windows and the scale ratio. Nothing is measured during the gesture. On release the store commits the rectangle and notifies state listeners once.

### Surfaces

Windows are always positioned inside a surface, and coordinates are always relative to it.

- `WindowManager.Boundary` renders an element in the normal flow that the consumer styles. Windows cannot leave it.
- `WindowManager.Viewport` renders a fixed layer over the whole viewport through a portal to `document.body`, with `pointer-events: none` on the layer and `auto` on the windows.

A manager has exactly one surface. Rendering a second one under the same `WindowManager.Root` throws in development. Two desktops on one page are two managers.

`Window.Root` can be declared anywhere under `WindowManager.Root`, for example next to the button that opens it. `Window.Frame` renders into the surface through a portal. The surface element only exists after mount, so frames render in a second pass that React runs before the browser paints. A `ResizeObserver` on the surface (and `visualViewport` resize for the viewport surface) updates the bounds, and the store re-clamps every window.

`keepInBounds` decides how strict clamping is: `"full"` (default, the whole window stays inside) or `"titlebar"` (the window may leave as long as part of its title bar stays reachable).

### Pointer gestures

Pointer Events only. On `pointerdown` on a handle: primary pointer and main button only, `setPointerCapture` on the handle, listeners for move, up, cancel and `lostpointercapture` on the handle itself. The gesture ends once, whichever of those arrives first. Capture also keeps the gesture alive over iframes.

- `touch-action: none` on handles only, so the page still scrolls elsewhere.
- Text selection is locked on the document for the length of the gesture.
- A drag starts after a 3 px threshold, and never from an interactive element inside the title bar (button, link, input, or anything marked `data-no-drag`), so title bar buttons stay clickable.
- `Escape` during a gesture cancels it and returns the window to where it started. The gesture takes the key first and stops it, so it never also triggers `closeOnEscape`.
- A scaled ancestor is handled automatically: the ratio of `getBoundingClientRect().width` to `offsetWidth` is measured when the gesture starts and pointer deltas are divided by it. The old `scaleMultiplier` prop disappears.

### Keyboard and single-pointer alternatives

- The title bar is focusable. Arrow keys move the window by a step (default 16 px, or the grid size when a grid is set). Shift with an arrow key resizes from the bottom-right corner. Enter or a double click toggles maximize.
- `Window.Maximize`, `Window.Minimize`, `Window.Close` and `Window.Snap zone="left"` are real buttons. Together with `moveBy` and `resizeBy` on `useWindow()` they let a consumer build a move and resize menu. These are the non-dragging alternative that WCAG 2.5.7 asks for. The docs include a ready example.
- Resize handles are pointer targets only and are hidden from assistive technology, because the keyboard and the buttons cover the same function. Their hit area is at least 24 by 24 CSS px at corners (WCAG 2.5.8).
- F6 and Shift+F6 move focus to the next and previous window while focus is inside one of the manager's windows. Frames are portaled, so "inside" is decided by the registry or by React's event bubbling, not by DOM containment. It can be turned off or rebound.
- Position and size changes made from the keyboard are announced through one polite live region owned by the manager, debounced. The messages are functions the consumer can replace.

### Accessibility semantics

`Window.Frame` has `role="dialog"`, `aria-modal="false"` and `aria-labelledby` pointing at `Window.Title` (or `aria-label` when there is no title part). It takes focus when the window opens or is activated. When it closes, focus returns to the element that had focus when it was opened (the trigger, a taskbar button, whatever it was), if that element is still in the document. Otherwise focus is left alone. Escape does not close a window by default, because these are not modal dialogs. `closeOnEscape` turns it on. `inert` is never applied to sibling windows.

Snap and maximize transitions are the consumer's CSS. The frame exposes `data-*` state and the docs show transitions wrapped in `prefers-reduced-motion`.

### State exposed for styling

On the frame: `data-window`, `data-active`, `data-dragging`, `data-resizing`, `data-stage="normal|minimized|maximized|snapped"`, `data-zone`, `data-topmost`. Boolean states are present or absent. Parts follow the conventions of current headless libraries: dotted compound names, a `render` prop that takes an element or a function of `(props, state)` and merges class, style, handlers and refs, and `className` accepted as a string or a function of state.

### Open, closed and minimized

- A closed window is not rendered. `keepMounted` keeps it in the tree, hidden.
- A minimized window stays mounted, so its content keeps its state, and the frame hides itself with an inline `display: none`. An inline style is used because a consumer's own `display` rule would silently undo the `hidden` attribute. `hideWhenMinimized={false}` on the frame turns that off for consumers who animate the minimized state themselves from `data-stage="minimized"`.
- While a window is maximized or snapped, its rectangle is the zone's rectangle and is recomputed when the bounds change. `restoreRect` holds the last normal rectangle and survives any chain of maximize and snap until the window is restored or moved by hand.
- `useWindows()` returns every registered window with id, title, open, stage and active, which is what a taskbar or dock needs.

### Controlled and uncontrolled

- `Window.Root`: `id` (required, chosen by the consumer and stable across visits, because saved layouts are keyed by it); `open` / `defaultOpen` / `onOpenChange`; `defaultPosition`, `defaultSize` (numbers, percentages of the surface, or `"center"`); `minSize`, `maxSize`, `aspectRatio`; `draggable`, `resizable`, `alwaysOnTop`, `keepMounted`, `closeOnEscape`; `onRectChange` (every frame, for people who need it) and `onRectChangeEnd` (when a gesture or command commits); `onStageChange`.
- A window with no `defaultPosition` is placed by cascading from the last opened window, so new windows do not pile up in one corner.
- `WindowManager.Root`: `layout` / `defaultLayout` / `onLayoutChange`, `persist`, `snap`, `keepInBounds`, `manager` (a store created outside React, for tests or imperative use).

When the same thing is set in several places, the order is: a controlled prop (`open` on a window, `layout` on the manager) always wins; then the saved layout from `persist`; then `defaultLayout`; then the window's own `defaultOpen`, `defaultPosition` and `defaultSize`. A window that registers after the layout has loaded takes its saved entry if there is one.

### Snapping

Configured on the manager, overridable per window: `edges` (the surface's edges), `grid`, `windows` (the edges of other windows), `zones` (drag to the left or right edge for a half, to a corner for a quarter, to the top for maximize), and one `threshold`. While a drag is over a zone, `WindowManager.SnapPreview` renders an element with the target rectangle so the consumer can style the preview. Dragging a snapped or maximized window away restores its previous size under the pointer.

### Persistence

`persist={{ key, storage?, version? }}` on the manager saves the layout after each commit and restores it on mount. The saved form is `{ version, windows, order, activeId }`. Rectangles are re-clamped against the current bounds when loaded. A version mismatch discards the saved layout. The active window is saved so that restoring a layout puts focus back where it was instead of on whichever window is on top, and so that applying a layout that equals the current one changes nothing. The state of a window that is not mounted is kept, so that it returns to its place when it mounts again; because window ids can come from data, the store has `forget(id)` and a window can be told not to be remembered when it unmounts. Storage defaults to `localStorage` and is read inside a layout effect, never during render.

### Server rendering

- The React entry file itself carries no `"use client"` directive. It only re-exports: each namespace of parts (`export * as WindowManager from …`) and the hooks come from client modules that do start with the directive. Measured on 2026-12-20 with Next.js 16.5 (Turbopack and webpack) and Next.js 14.2: when the whole entry is one `"use client"` file, `<WindowManager.Root>` in a Server Component fails, because the server cannot read a member off a client reference; with a directive-free entry over client modules each part is its own client reference and it works, in Server and Client Components alike. `createWindowManager` and `parseLayout` are pure and stay importable on the server. The `core` entry has no directive at all.
- Bundlers tend to drop or misplace the directive, so the build is checked after every build (which files start with it and which must not), and a small Next.js app that uses the parts from a Server Component is built in CI from the packed tarball.
- Layout effects go through an isomorphic helper so React 18 does not warn on the server.
- No access to `window`, `document` or storage during render.
- Hooks read the store through `useSyncExternalStore` with a server snapshot.
- Frames are portaled into the surface, and portals do not render on the server, so the server output contains no windows and cannot mismatch. On the client the first measurement and the saved layout are applied in a layout effect, before the first paint.
- Effects tolerate being torn down and re-created (React `Activity`, Strict Mode): they re-measure on every setup.

### React specifics

- `forwardRef` is used so refs work on React 18 as well as 19.
- The source follows the Rules of React and passes the React Compiler lint rules in `eslint-plugin-react-hooks` 7. The package ships uncompiled, which keeps it free of a runtime dependency for React 18.

### Growth

- 10 times the windows (30 to 50): a gesture touches only the dragged window's element. Snapping to other windows is a linear scan over rectangles cached at gesture start. State hooks select the slice they need, so opening one window does not re-render the others.
- 100 times (hundreds of windows): window-to-window snapping becomes the first cost and can be limited to nearby rectangles without changing the API. Nothing in the state shape blocks that.
- Contributors: geometry is pure functions with table-driven tests, so most behaviour changes do not need a browser to verify.

## Tooling

Versions are the ones current on 2026-12-19.

| Area | Choice | Runner-up and why it lost |
| --- | --- | --- |
| Package manager | pnpm 12. Delete `yarn.lock`, `.pnp.cjs`, `.pnp.loader.mjs` | npm works, pnpm is stricter about undeclared dependencies |
| Build | tsdown 0.23, ESM only, declarations, `publint` and `attw` checks on | tsup is no longer maintained and points to tsdown. CJS is dropped because Node can `require` ESM since 20.19 and 22.12 |
| Types | TypeScript 6.0.x, strict | TypeScript 7 is not supported by typescript-eslint yet |
| Unit tests | Vitest 5 in Node for `core` | |
| Interaction tests | Vitest Browser Mode with the Playwright provider and `vitest-browser-react`, on Chromium, Firefox and WebKit | jsdom has no layout and no real pointer events |
| Accessibility tests | `axe-core` called directly | `vitest-axe` has had no release since 2022 |
| Type tests | `expectTypeOf` from Vitest | |
| Lint and format | ESLint 10, typescript-eslint 8, `eslint-plugin-react-hooks` 7, Prettier with a real config | Biome and Oxlint are faster, but parity with the React Compiler rules is not confirmed |
| Size | `size-limit`, run in CI | |
| Dev playground | the existing Vite app in `dev/`, rewritten against the new API | |

`package.json`: `exports` for `.` and `./core`, `sideEffects: false`, `engines.node`, `files` limited to `dist` and the docs meant for consumers, peer range `^18 || ^19`.

## Repository

Modelled on `lonesome`, in the same plain tone:

- `LICENSE` (MIT; the file is missing today).
- `CHANGELOG.md` in Keep a Changelog form, written by hand.
- `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`.
- `AGENTS.md` (commands, the rules that are easy to break, where things are) and `CLAUDE.md` that points to it. The stale `agent.md` is removed. A consumer-facing `llms.txt` is generated for the docs site later.
- `docs/ARCHITECTURE.md` and `docs/adr/` with one record each for: the core and React split, direct DOM writes during gestures, ESM only, portaled surfaces.
- `docs/MIGRATION.md` from 0.x.
- `.github/`: bug and feature templates, pull request template, Dependabot for npm and Actions (TypeScript major and minor pinned), `ci.yml`, `release.yml`.
- `.editorconfig`, `.gitattributes` with `* text=auto eol=lf`, a `.gitignore` that covers the new tools.

### CI

On every push to `main` and every pull request: install, lint, format check, type check, core tests, browser tests on a matrix of React 18 and 19, build, `publint`, `attw`, size check, and a check that `dist` starts with `"use client"` where it should. Actions are pinned by commit SHA.

### Releases

The same flow as `lonesome`: set the version, move **Unreleased** in the changelog under the new version, commit, tag `vX.Y.Z`, push. The release workflow runs the whole CI, publishes to npm through Trusted Publishing (OIDC, no stored token, provenance attached) and creates the GitHub release with the notes taken from the changelog. Pre-releases (`1.0.0-rc.N`) go to the `next` dist-tag.

Changesets was considered and not chosen. For one package and one maintainer it adds a bot, a version pull request and generated changelog text, where a hand-written changelog and a tag do the job.

After 1.0.0 is out, every 0.x version is deprecated on npm with a message that points to the migration guide.

## Testing

- **Core, in Node:** every geometry function with tables of cases, including the degenerate ones (bounds smaller than the window, zero sizes, min larger than max). Store actions: order, focus after close, stage transitions and what restore returns to, layout round trip.
- **Browser:** drag and resize with mouse, touch and pen pointer types; pointer cancel and lost capture; a scaled ancestor; an iframe under the pointer; the boundary shrinking; keyboard move and resize; F6 cycling; focus on open and return on close; snap zones and the preview; persistence across a remount; no re-render of window content during a drag (counted with a render counter).
- **Limit of the browser tests:** touch and pen are exercised with synthesized `PointerEvent`s, which proves the code paths and not real devices. Before 1.0.0 the demo is tried by hand on a real iOS device, where WebKit's pointer capture has known bugs.
- **Server:** `renderToString` of the documented examples does not throw, and hydrating the result logs no warning.
- **Accessibility:** axe on the documented examples, plus explicit assertions for role, name and focus.
- **Docs:** the examples in the README and docs are real files that are type-checked and rendered in tests.

## Order of work

1. Tooling: pnpm, tsdown, Vitest, lint, a minimal CI that is green.
2. Core geometry, then the store, test first.
3. React layer: manager, surfaces, frame, title bar, resize handles, buttons, hooks.
4. Keyboard, focus, announcements.
5. Snapping to windows and zones, cascade and tile.
6. Persistence and the controlled layout.
7. Server rendering and React 18 checks.
8. Repository files, architecture note, decision records, migration guide.
9. Release workflow and a first `1.0.0-rc.1` on `next`.

Two later pieces of work get their own design: the public demo and docs site on GitHub Pages, and the README with its banner and demo recording, which is made from the running demo. 1.0.0 is tagged after those.

## Left to the builder

- Internal file layout inside `src/`, and the names of internal helpers.
- The exact prop names of the snap configuration and the shape of `SnapZone`.
- Default values where this document gives none (cascade offset, announcement debounce, snap threshold).
- Whether `Window.DragHandle` and `Window.TitleBar` share one implementation.
- The size budget: measure after the first full build and set the limit slightly above it. 8 kB min+gzip for the React entry is the target, not a reason to cut a feature; a larger measured size is reported to the maintainer with what weighs most.
- The Playwright browser set on pull requests versus `main`, if the full matrix turns out slow.

## Open decisions for the maintainer

1. **The npm name: decided on 2026-12-20, `react-floating-windows`.** The old name said "modals" for something that is not a modal library, and it sat next to the unrelated and much larger `react-window`. The new name was free on npm on 2026-12-19. What the rename touches, so none of it is forgotten:
   - `package.json` (`name`, `repository`, `bugs`, `homepage`), every import in docs and examples, the README.
   - The GitHub repository name and description. GitHub redirects the old URL, but the remote and every link are updated anyway.
   - npm: a new name needs one manual first publish before trusted publishing can be set up. After that, every version of `react-window-modals` is deprecated with a message that points to the new package.
   - The maintainer's personal website (separate repository `personal-website`): the project page `content/projects/react-window-modals.en.mdx` (title, npm link, description, the import in its code sample), its slug in `e2e/project.spec.ts` and `src/lib/content.test.ts`, and a redirect from the old page URL if the slug changes.
   - The GitHub profile README, if it lists the project (it did not on 2026-12-20).
2. **Publishing.** Pushing tags, publishing to npm, turning on GitHub Pages and changing repository settings are done by the maintainer or with his explicit go-ahead each time.

# v1, plan 2 of 3: the React layer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A React 18/19 layer of unstyled compound parts over the core store, so that `<WindowManager.Root>` and `<Window.Root>` give a consumer movable, resizable, keyboard-accessible, server-safe windows.

**Architecture:** React reads the store through `useSyncExternalStore` with selectors, and only for things React renders (open, stage, order, active, gesture flags). Each frame writes its own rectangle to CSS variables from the store's rectangle listener, so a drag never re-renders. Frames are portaled into the manager's one surface.

**Tech Stack:** React 19 (dev) with peers `^18 || ^19`, Vitest 5 Browser Mode with the Playwright provider and `vitest-browser-react`, `axe-core`, `eslint-plugin-react-hooks` 7, tsdown with two entries, `size-limit`.

**Spec:** `docs/superpowers/specs/2026-12-19-v1-redesign-design.md`

**Builds on:** plan 1. The core's public surface is `src/core/index.ts`; read it and `src/core/store.ts` for the exact types (`WindowManager`, `ManagerState`, `WindowState`, `Layout`, `Gesture`, `SnapOptions`).

## Global Constraints

- Zero runtime dependencies. React and React DOM are peers.
- TypeScript stays on `~6.0`. ESM only. Node `>=22.18`.
- `src/core` stays free of React and DOM. A second `tsc` run with no DOM lib over `src/core` enforces it.
- No access to `window`, `document`, `navigator` or storage during render. Effects, event handlers and ref callbacks only.
- No React state update on a pointer move. A gesture touches the store's live rectangle and the frame's CSS variables, nothing else.
- Every layout effect goes through `useIsomorphicLayoutEffect`.
- Components that need a ref use `forwardRef` (React 18 support). The code passes the React Compiler rules of `eslint-plugin-react-hooks` 7 without disabling them; a disable needs a comment that says why and is reported as a concern.
- The library sets only the inline styles a part needs to function (listed per part below). No class names, no colours, no stylesheet.
- Text an end user could see or hear (ARIA labels, announcements) comes from the `labels` prop with English defaults.
- English everywhere. Comments say why, not what.
- Before using a tool's option, check the installed version's own docs. Vitest Browser Mode, its Playwright provider and tsdown all moved quickly in 2026.
- Implementers do not commit, push or tag. The controller commits after review.
- Windows with Git Bash: write files with the file-writing tool, read a command's own exit code.

## Review Focus

1. A consumer's `display` or `position` rule on the frame or surface class: minimized and closed windows stay hidden, and windows stay positioned. (Task 3)
2. A surface that is hidden (`display: none`) or `0 x 0` at mount and shown later: windows appear placed, not at `0, 0` with size `0`. (Task 2)
3. A window unmounted in the middle of its own drag (route change, conditional render): no error, no stuck `user-select: none` on the document, no leaked listener. (Task 4)
4. Two windows with the same `id` under one manager: a clear error that names the id, not a silent overwrite. (Task 3)
5. Storage that throws or holds junk (`localStorage` disabled, quota exceeded, a value that is not JSON): the manager works without persistence and logs nothing in production. (Task 6)

---

## File structure

```
src/index.ts                     the React entry; re-exports the public core API too
src/react/
  context.ts                     ManagerContext, WindowContext
  useIsomorphicLayoutEffect.ts
  useStoreSelector.ts            useSyncExternalStore with a memoized selector
  render.tsx                     the `render` prop, class and style as functions of state, prop and ref merging
  labels.ts                      Labels type and DEFAULT_LABELS
  hooks.ts                       useWindowManager, useWindow, useWindows
  manager/
    parts.ts                     export { Root, Boundary, Viewport, SnapPreview }
    WindowManagerRoot.tsx
    Surface.tsx                  Boundary and Viewport
    SnapPreview.tsx
    layoutSync.ts                controlled layout, onLayoutChange, persistence
    Announcer.tsx
  window/
    parts.ts                     export { Root, Trigger, Frame, TitleBar, Title, DragHandle, ResizeHandle, Close, Minimize, Maximize, Snap }
    WindowRoot.tsx
    WindowTrigger.tsx
    WindowFrame.tsx
    WindowTitle.tsx
    WindowDragHandle.tsx         DragHandle and TitleBar
    WindowResizeHandle.tsx
    WindowButtons.tsx            Close, Minimize, Maximize, Snap
    useGesture.ts                pointer capture, threshold, rAF batching, coordinate mapping
tests/react/                     browser tests, one file per task area, plus helpers.tsx
tests/ssr/                       Node tests with react-dom/server
scripts/check-dist.mjs           asserts the directive and the entry boundaries after a build
dev/                             the playground
```

`src/index.ts` exports: `export * as WindowManager from "./react/manager/parts"`, `export * as Window from "./react/window/parts"`, the three hooks, `createWindowManager`, `parseLayout`, the `Labels` type, and the core's public types.

## Public API (the contract for every task)

```ts
// WindowManager.Root
type WindowManagerRootProps = {
  manager?: WindowManager;              // a store created outside; the option props below are then ignored
  keepInBounds?: KeepInBounds;
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  defaultLayout?: Layout;
  layout?: Layout;
  onLayoutChange?: (layout: Layout) => void;
  persist?: { key: string; storage?: Storage; version?: number };
  cycleKey?: string | false;            // default "F6"
  labels?: Partial<Labels>;
  children?: ReactNode;
};

// WindowManager.Boundary, WindowManager.Viewport: div props + `render`
// WindowManager.SnapPreview: div props + `render`; renders only while a drop target exists

// Window.Root
type WindowRootProps = {
  id: string;
  title?: string;                       // what useWindows() reports
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultPosition?: { x: PositionValue; y: PositionValue };
  defaultSize?: { width: Length; height: Length };   // default { width: 480, height: 320 }
  minSize?: Size;
  maxSize?: Size;
  aspectRatio?: number;
  alwaysOnTop?: boolean;
  snap?: Partial<SnapOptions> | false;
  draggable?: boolean;                  // default true
  resizable?: boolean;                  // default true
  closeOnEscape?: boolean;              // default false
  keepMounted?: boolean;                // default false
  onRectChange?: (rect: Rect) => void;      // every change, including each frame of a gesture
  onRectChangeEnd?: (rect: Rect) => void;   // committed changes only
  onStageChange?: (stage: Stage) => void;
  children?: ReactNode;
};

// Window.Trigger: button props + `render` + `windowId?: string` (needed outside a Window.Root) + `action?: "open" | "toggle"` (default "open")
// Window.Frame: div props + `render` + `hideWhenMinimized?: boolean` (default true)
// Window.TitleBar: div props + `render` + `keyboardStep?: number` (default 16, or the snap grid when one is set)
// Window.DragHandle: div props + `render`
// Window.Title: div props + `render`
// Window.ResizeHandle: div props + `render` + `direction: ResizeDirection`
// Window.Close, Window.Minimize, Window.Maximize: button props + `render`
// Window.Snap: button props + `render` + `zone: SnapZone`

// Every part: `className?: string | ((state: PartState) => string)`, `style?: CSSProperties | ((state: PartState) => CSSProperties)`,
// `render?: ReactElement | ((props: HTMLProps, state: PartState) => ReactElement)`.
type WindowPartState = {
  id: string; open: boolean; active: boolean; topmost: boolean;
  stage: Stage; zone: SnapZone | null; dragging: boolean; resizing: boolean;
};

// hooks
function useWindowManager(): WindowManager;
function useWindow(id?: string): UseWindowResult;   // id may be omitted inside a Window.Root
type UseWindowResult = {
  id: string; title: string | undefined;
  isOpen: boolean; isActive: boolean; isDragging: boolean; isResizing: boolean;
  stage: Stage; zone: SnapZone | null; rect: Rect;   // the committed rectangle
  open(): void; close(): void; toggle(): void; activate(): void;
  minimize(): void; maximize(): void; toggleMaximize(): void; restore(): void; snap(zone: SnapZone): void;
  moveTo(point: Point): void; moveBy(delta: Point): void;
  resizeTo(size: Size): void; resizeBy(delta: Size): void; setRect(rect: Rect): void;
};
function useWindows(): readonly WindowInfo[];       // registration order
type WindowInfo = { id: string; title: string | undefined; isOpen: boolean; isActive: boolean; stage: Stage };

// labels.ts
type Labels = {
  close: string; minimize: string; maximize: string; restore: string;
  snap: (zone: SnapZone) => string;
  titleBarHelp: string;                 // "Use the arrow keys to move the window. Hold Shift to resize it."
  moved: (rect: Rect) => string;        // "Moved to 120, 80"
  resized: (rect: Rect) => string;      // "Resized to 400 by 300"
};
```

Data attributes, present or absent unless a value is shown. On the frame: `data-window="<id>"`, `data-open`, `data-active`, `data-topmost`, `data-dragging`, `data-resizing`, `data-stage="normal|minimized|maximized|snapped"`, `data-zone="<zone>"`. Every other window part carries the same state attributes except `data-window`. Triggers carry `data-open` and `data-active`. Resize handles add `data-direction`. The surface has `data-window-surface`, and `data-dragging` / `data-resizing` while any gesture runs. The snap preview has `data-zone` (a zone or `maximize`).

Inline styles the library sets, and nothing else:

| Part | Style |
| --- | --- |
| Boundary | `position: relative; isolation: isolate` |
| Viewport | `position: fixed; inset: 0; isolation: isolate; pointer-events: none` |
| Frame | `position: absolute; top: 0; left: 0; box-sizing: border-box; pointer-events: auto; transform: translate3d(var(--window-x), var(--window-y), 0); width: var(--window-width); height: var(--window-height); z-index: var(--window-z)`; plus `visibility: hidden` until the window is placed; plus `display: none` when minimized (unless `hideWhenMinimized={false}`) or closed with `keepMounted` |
| TitleBar, DragHandle | `touch-action: none` |
| ResizeHandle | `position: absolute; touch-action: none; cursor: <per direction>`, and the placement for its direction: edges are 8 px thick along their edge, corners are 24 by 24 px, all centred on the frame's border |
| SnapPreview | `position: absolute; top: 0; left: 0; pointer-events: none; transform`, `width`, `height` of the target rectangle |

A consumer's `style` is merged after the library's, except for the properties in this table on the frame (`position`, `top`, `left`, `transform`, `width`, `height`, `z-index`, and `display` when the library is hiding the frame), which the library sets last.

---

### Task 1: Tooling for React and the browser

**Files:** modify `package.json`, `tsconfig.json`, `tsdown.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.github/workflows/ci.yml`, `.gitignore`; create `tsconfig.core.json`, `scripts/check-dist.mjs`, `src/index.ts`, `tests/react/smoke.test.tsx`, `tests/ssr/smoke.test.tsx`.

**Produces:** scripts `test` (all projects), `test:core`, `test:browser`, `test:ssr`, `size`, and a `check` that includes them.

- [ ] **Step 1: Dependencies** (dev): `react`, `react-dom`, `@types/react`, `@types/react-dom` (all 19), `@vitest/browser` and the Playwright provider package the installed Vitest asks for, `playwright`, `vitest-browser-react`, `axe-core`, `eslint-plugin-react-hooks`, `size-limit` with the preset that measures a library without a paid service. Install the Playwright browsers (Chromium, Firefox, WebKit).
- [ ] **Step 2: TypeScript.** `tsconfig.json` gains `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `jsx: "react-jsx"`, and includes `src`, `tests`, `dev`, `scripts` and the config files. `tsconfig.core.json` extends it with `lib: ["ES2022"]`, `types: []`, and includes only `src/core`. `typecheck` runs `tsc --noEmit` for both.
- [ ] **Step 3: Build.** Two entries: `index` from `src/index.ts` and `core/index` from `src/core/index.ts`. `react`, `react-dom` and `react/jsx-runtime` are external. `dist/index.js` must start with `"use client";` and `dist/core/index.js` must not contain it. `exports` gains `"."` beside `"./core"`.
- [ ] **Step 4: `scripts/check-dist.mjs`.** Exits non-zero unless: `dist/index.js` begins with the directive; `dist/core/index.js` and every chunk it imports contain neither the directive nor an import of `react`; both `.d.ts` files exist. `check` runs it after the build.
- [ ] **Step 5: Vitest projects.** `core` (Node, `tests/core`), `ssr` (Node, `tests/ssr`), `browser` (Browser Mode, Playwright provider, headless, instances Chromium, Firefox and WebKit, `tests/react`). Screenshots on failure go to a git-ignored directory.
- [ ] **Step 6: Lint.** Add `eslint-plugin-react-hooks` recommended (which includes the React Compiler rules) for `src/react`, `tests/react`, `tests/ssr`, `dev`. Add a rule for `src/core/**` that forbids importing `react`, `react-dom` or anything from `../react`.
- [ ] **Step 7: Size.** `size-limit` entries for `dist/index.js` (`react`, `react-dom` and `react/jsx-runtime` ignored) and `dist/core/index.js`, each measured min+gzip with everything it imports. Measure first, then set each limit to the measured size plus 10 %, rounded up to 0.1 kB, and put the measured numbers in the report. `size` runs after the build in `check`. Task 6 sets the final limits once the React layer exists.
- [ ] **Step 8: Smoke tests.** `src/index.ts` exports `createWindowManager` and the core types for now. `tests/react/smoke.test.tsx` renders `<button>hi</button>` with `vitest-browser-react` and asserts it is visible. `tests/ssr/smoke.test.tsx` asserts `renderToString(<p>hi</p>)` contains `hi`.
- [ ] **Step 9: CI.** One job as before for lint, types, core and ssr tests, build, package checks, size. A second job `browser` with a matrix over React `18` and `19`: install, for 18 run `pnpm add -D react@18 react-dom@18 @types/react@18 @types/react-dom@18` without saving the lockfile change, install Playwright browsers with their system dependencies, run `pnpm test:browser` and `pnpm test:ssr`. Actions pinned by SHA.
- [ ] **Step 10: Verify.** `pnpm check` exits 0 and the browser smoke test passes on all three browsers. Report the versions installed and any option that differed from this task's text.

---

### Task 2: Manager, surfaces, store hooks

**Files:** create `src/react/context.ts`, `useIsomorphicLayoutEffect.ts`, `useStoreSelector.ts`, `render.tsx`, `labels.ts`, `hooks.ts`, `manager/parts.ts`, `manager/WindowManagerRoot.tsx`, `manager/Surface.tsx`; modify `src/index.ts`; tests `tests/react/helpers.tsx`, `tests/react/manager.test.tsx`, `tests/react/render.test.tsx`, `tests/ssr/manager.test.tsx`.

**Produces:**

```ts
// context.ts
type ManagerContextValue = {
  store: WindowManager;
  labels: Labels;
  cycleKey: string | false;
  surface: HTMLElement | null;                        // state: set when the surface mounts
  setSurface(element: HTMLElement | null): void;      // throws in development if a second surface registers
  frames: Map<string, HTMLElement>;                   // frame elements by window id, for focusing
  announce(message: string): void;                    // a no-op until Task 5 provides the live region
};
const ManagerContext: Context<ManagerContextValue | null>;
function useManagerContext(part: string): ManagerContextValue;   // throws "<part> must be used inside <WindowManager.Root>"
// useStoreSelector.ts
function useStoreSelector<T>(store: WindowManager, selector: (state: ManagerState) => T, isEqual?: (a: T, b: T) => boolean): T;
// render.tsx
function useRenderElement<State>(tag: "div" | "button", props: PartProps<State>, state: State, own: { ref?: Ref<HTMLElement>; props: HTMLProps; dataAttributes: Record<string, string | boolean | undefined> }): ReactElement;
```

- [ ] **Step 1: `render.test.tsx`.** For a test part built on `useRenderElement`: the default element is the tag; `render={<section />}` replaces the tag and keeps the part's props; `render={(props, state) => ...}` receives both; `className` as a function gets the state; the consumer's and the part's `onClick` both run, consumer first, and the part's is skipped if the consumer called `preventDefault()`; both refs receive the element; a boolean data attribute is present with an empty value when true and absent when false.
- [ ] **Step 2: `manager.test.tsx`.**
  - `useWindowManager()` outside a root throws an error that names the hook.
  - `<WindowManager.Root>` creates one store and keeps it across re-renders; with `manager={store}` the hook returns that store.
  - Changing the `snap` or `keepInBounds` prop reaches the store (`setOptions`), visible through behaviour: a registered window is re-fitted after `keepInBounds` changes.
  - `<WindowManager.Boundary style={{ width: 800, height: 600 }}>` sets the store's bounds to `800 x 600`, and resizing the element to `400 x 300` updates them. A boundary with a 10 px border and 800 px content width reports `800`.
  - A boundary that starts with `display: none` reports no bounds; when shown, the bounds arrive and a registered window becomes `placed`. (Review Focus 2)
  - `<WindowManager.Viewport>` renders into `document.body` and reports the viewport's size.
  - Two surfaces under one root throw in development.
  - `useWindows()` returns the same array object across re-renders while nothing changed, and a new one after a window opens.
  - `useStoreSelector` does not re-render its component when an unrelated part of the state changes (count renders).
- [ ] **Step 3: `tests/ssr/manager.test.tsx`.** `renderToString` of a root with a boundary and a component that calls `useWindows()` does not throw and renders the boundary element. No test may see a warning on `console.error`.
- [ ] **Step 4: Implement.** Notes:
  - The store is created once with `useState(() => createWindowManager(...))`. Creating it is pure, so it is safe on the server.
  - `useStoreSelector` memoizes the selection the way `useSyncExternalStoreWithSelector` does, without writing to a ref during render. The server snapshot is the store's own snapshot.
  - The surface measures `clientWidth` and `clientHeight` in a layout effect and from a `ResizeObserver`; the viewport surface also re-measures on `visualViewport` resize. It mounts its portal only on the client.
  - `hooks.ts` in this task: `useWindowManager` and `useWindows`. `useWindow` comes with Task 3.

---

### Task 3: Window root, frame, title, trigger, buttons

**Files:** create `src/react/window/parts.ts`, `WindowRoot.tsx`, `WindowFrame.tsx`, `WindowTitle.tsx`, `WindowTrigger.tsx`, `WindowButtons.tsx`; modify `src/react/context.ts`, `hooks.ts`, `src/index.ts`; tests `tests/react/window.test.tsx`, `tests/ssr/window.test.tsx`.

**Produces:**

```ts
type WindowContextValue = {
  id: string;
  draggable: boolean;
  resizable: boolean;
  closeOnEscape: boolean;
  keepMounted: boolean;
  titleId: string | undefined;                 // set by Window.Title
  setTitleId(id: string | undefined): void;
  requestOpen(open: boolean): void;            // controlled: only calls onOpenChange; uncontrolled: changes the store
};
function useWindowContext(part: string): WindowContextValue;
function useWindowPartState(id: string): WindowPartState;
```

The test helper `renderDesktop(children, rootProps?)` renders a root with an `800 x 600` boundary.

- [ ] **Step 1: `window.test.tsx`, registration and rendering.**
  - A `Window.Root id="a" defaultOpen` with a frame renders one element with `data-window="a"`, `role="dialog"`, `aria-modal="false"`, inside the boundary element, although the root is declared outside it.
  - With `defaultPosition={{ x: 100, y: 50 }}` and `defaultSize={{ width: 300, height: 200 }}` the frame's bounding box is at the boundary's left + 100 and top + 50, and is `300 x 200`. The CSS variables on the element are `100px`, `50px`, `300px`, `200px`.
  - With no `defaultSize` the frame is `480 x 320`. With no `defaultPosition` two windows sit at `32, 32` and `64, 64`.
  - A closed window renders no frame. With `keepMounted` it renders a frame with `display: none`.
  - `data-active` and `data-topmost` are on the last opened window only; `--window-z` of the top window is larger than the other's.
  - A consumer class that sets `display: flex; position: relative` on the frame: a minimized window is still not visible, and an open one is still at its position. (Review Focus 1)
  - `Window.Title` gives the frame its accessible name: `page.getByRole("dialog", { name: "Notes" })` finds it. Without a title part, `aria-label` on the frame is used.
  - Two roots with `id="a"` under one manager throw an error that contains `"a"`. (Review Focus 4)
  - Unmounting a root removes its window from `useWindows()`. Mounting it again restores its last position.
- [ ] **Step 2: `window.test.tsx`, open state.**
  - Uncontrolled: `Window.Trigger` opens the window and calls `onOpenChange(true)` once; `Window.Close` closes it and calls `onOpenChange(false)` once.
  - Controlled with `open={false}` and a parent that ignores `onOpenChange`: clicking the trigger calls `onOpenChange(true)` and the window stays closed. When the parent then sets `open`, it opens.
  - Controlled, closed from the store (`manager.close("a")` while `open` is `true`): `onOpenChange(false)` is called once.
  - A trigger outside any `Window.Root` works with `windowId="a"`, and has `aria-expanded` matching the open state. With `action="toggle"` a second click closes the window.
  - `Window.Minimize` hides the frame and keeps its content mounted (an input inside keeps its typed value after restore). `Window.Maximize` makes the frame fill the boundary, has the accessible name "Restore" while maximized and "Maximize" otherwise, and a second click restores. `Window.Snap zone="left"` puts the frame on the left half.
  - `useWindow()` inside a root reports `isOpen`, `stage`, `isActive`, and its `maximize()` works. `useWindow("missing")` returns `isOpen: false` and its actions do nothing.
  - Prop changes reach the store: changing `minSize` to something larger than the current size grows the window; changing `alwaysOnTop` puts it above an active window.
  - `onStageChange` fires with `"maximized"` then `"normal"`; `onRectChangeEnd` fires once per command with the new rectangle.
- [ ] **Step 3: `tests/ssr/window.test.tsx`.** `renderToString` of a root, boundary, an open window with title bar parts and a trigger does not throw; the HTML contains the trigger and no element with `data-window`. In the browser project, hydrating that same HTML with `hydrateRoot` logs nothing on `console.error`, and the window is visible afterwards.
- [ ] **Step 4: Implement.** Notes:
  - `Window.Root` registers in a layout effect and unregisters in its cleanup; later prop changes go through `configure`. It renders no element of its own.
  - Open state: parts call `requestOpen`. A separate effect reports store-side changes through `onOpenChange`, skipping the value the `open` prop already has. The `open` prop is pushed to the store when the prop changes, not when the store changes.
  - The frame returns `null` until the surface exists. Its layout effect writes the four variables from `getRect` and subscribes with `subscribeRect`. `--window-z` is the window's position in `order`, starting at 1, rendered by React.
  - The frame registers its element in `frames` and activates its window on `pointerdown` and `focusin` (capture phase).
  - Buttons are `type="button"`. A default `aria-label` from `labels` is set only when the button has no children.

---

### Task 4: Pointer gestures

**Files:** create `src/react/window/useGesture.ts`, `WindowDragHandle.tsx`, `WindowResizeHandle.tsx`; modify `window/parts.ts`; tests `tests/react/gesture.test.tsx`, plus a pointer helper in `tests/react/helpers.tsx`.

**Produces:**

```ts
function useGesture(options: {
  kind: "move" | { resize: ResizeDirection };
  enabled: boolean;
  threshold: number;                                   // 3 for moving, 0 for resizing
  ignoreInteractive: boolean;                          // true for moving
}): { onPointerDown: (event: React.PointerEvent<HTMLElement>) => void };
```

The pointer helper dispatches real `PointerEvent`s on an element: `pointer(el).down({ x, y, pointerType?, button?, isPrimary? })`, `.move({ x, y })`, `.up()`, `.cancel()`, and `flushFrame()` which waits for the next animation frame.

- [ ] **Step 1: `gesture.test.tsx`, moving.** Window `a` at `100, 100`, size `300 x 200`, in an `800 x 600` boundary; pointer coordinates below are relative to the boundary's top-left.
  - Down on the title bar at `150, 110`, move to `170, 140`, frame flushed: the frame's box is at `120, 130`. Up: `useWindow().rect` is `x: 120, y: 130`.
  - A move of 2 px starts nothing; the frame has no `data-dragging`. A move of 4 px sets `data-dragging` on the frame and the surface. After up it is gone.
  - The same drag with `pointerType: "touch"` and with `"pen"` gives the same result.
  - A second pointer (`isPrimary: false`) and a right button (`button: 2`) start nothing.
  - Down on a `Window.Close` button inside the title bar, or on an element with `data-no-drag`, starts nothing, and the button's click still works.
  - `cancel()` after a move returns the frame to `100, 100`. `Escape` during a drag does the same and does not close a window that has `closeOnEscape`.
  - Losing capture without an up (`lostpointercapture` dispatched) commits the window where it is.
  - With the boundary inside an ancestor with `transform: scale(0.5)`: a pointer movement of 50 screen px moves the window by 100 of its own px.
  - A render counter inside the window's content does not increase between down and up (only at the start and end of the gesture).
  - `document.documentElement.style.userSelect` is `"none"` during the drag and back to its earlier value after.
  - Unmounting the window's root during its drag throws nothing, leaves `userSelect` restored and `manager.getSnapshot().gesture` `null`. (Review Focus 3)
  - `draggable={false}` starts nothing.
  - A maximized window dragged by its title bar restores its earlier size and follows the pointer.
  - One test drives the real mouse through the Playwright provider (a custom command or the provider's own drag) for a whole drag on Chromium. If this cannot be made reliable, report it as a concern and leave the test skipped with the reason in a comment.
- [ ] **Step 2: `gesture.test.tsx`, resizing.**
  - Eight `Window.ResizeHandle`s render with `data-direction`, `aria-hidden="true"`, and the right cursor (`ew-resize`, `ns-resize`, `nwse-resize`, `nesw-resize`).
  - Dragging the `right` handle by 50 px makes the frame `350` wide. Dragging `top-left` by `-20, -30` gives the box `80, 70, 320 x 230`.
  - Dragging `left` far past the boundary's edge stops at `x: 0`. Dragging below `minSize` stops at the minimum with the opposite edge still.
  - `data-resizing` is on the frame during the drag.
  - `resizable={false}` and a maximized window render no handles.
  - The bounding box of a corner handle is at least `24 x 24`.
- [ ] **Step 3: Implement.** Notes:
  - On `pointerdown`: check the guards, try `setPointerCapture` (inside `try`, because a synthesized pointer id cannot be captured), and attach `pointermove`, `pointerup`, `pointercancel`, `lostpointercapture` and a capturing `keydown` on the document. Everything is removed in one idempotent `end` function, which the hook also calls on unmount.
  - At the start, cache the surface's `getBoundingClientRect()`, `clientLeft`, `clientTop`, scroll offsets and the scale ratio `rect.width / offsetWidth` (1 when `offsetWidth` is 0). A client point maps to `(clientX - rect.left) / scale - clientLeft + scrollLeft`, and the same for y.
  - `beginGesture` is called when the threshold is passed, with the mapped start point. Moves store the latest point and call `gesture.update` once per animation frame; `up` flushes the pending point, then commits.
  - `pointerup` commits, `pointercancel` cancels, `lostpointercapture` without an earlier up commits.
  - `Window.TitleBar` is `DragHandle` plus the keyboard and double-click behaviour of Task 5. In this task it only drags.

---

### Task 5: Keyboard, focus, announcements

**Files:** create `src/react/manager/Announcer.tsx`; modify `WindowManagerRoot.tsx`, `WindowFrame.tsx`, `WindowDragHandle.tsx`, `WindowRoot.tsx`, `labels.ts`; tests `tests/react/keyboard.test.tsx`, `tests/react/a11y.test.tsx`.

- [ ] **Step 1: `keyboard.test.tsx`.** Window `a` at `100, 100`, `300 x 200`.
  - The title bar is reachable with Tab. `ArrowRight` moves the window to `x: 116`; `ArrowUp` to `y: 84`. With `keyboardStep={10}` the step is 10. With `snap={{ grid: 20 }}` and no `keyboardStep` it is 20.
  - `Shift+ArrowRight` makes it `316` wide; `Shift+ArrowUp` makes it `184` high. The position does not change.
  - `Enter` on the title bar maximizes; again restores. `Enter` on a button inside the title bar only activates that button. A double click on the title bar toggles maximize; a double click on a button inside it does not.
  - Arrow keys pressed while focus is in an input inside the title bar move the caret, not the window.
  - After a keyboard move, the manager's live region (`role="status"`) contains `Moved to 116, 100`; after a resize, `Resized to 316 by 200`. With `labels={{ moved: () => "Taşındı" }}` it contains that text.
  - The title bar has `aria-describedby` pointing at an element whose text is `labels.titleBarHelp`.
  - `F6` with focus inside window `a` moves focus into the next open window and makes it active; `Shift+F6` goes back. `cycleKey={false}` turns it off; `cycleKey="F8"` rebinds it.
  - `closeOnEscape`: `Escape` inside the window closes it. Without the prop it does not.
- [ ] **Step 2: `keyboard.test.tsx`, focus.**
  - Opening a window from a trigger moves focus to the frame. Closing it with `Window.Close` returns focus to the trigger.
  - If the trigger was removed meanwhile, closing leaves focus alone and throws nothing.
  - Windows that are open at mount do not take focus: `document.activeElement` is the body after the first render.
  - Clicking an input inside an inactive window activates the window and leaves focus in the input.
  - Closing the active window while another is open: focus goes to the opener if there is one, otherwise into the window that became active.
  - `manager.activate("b")` moves focus into `b`'s frame unless focus is already inside it.
- [ ] **Step 3: `a11y.test.tsx`.** `axe-core` reports no violations for: a desktop with two open windows with titles, title bar buttons and resize handles; the same with one window minimized and one maximized. The frame has `role="dialog"`, `aria-modal="false"` and an accessible name.
- [ ] **Step 4: Implement.** Notes:
  - Focus on activation runs in a passive effect when `active` turns true after mount, and focuses the frame with `preventScroll` unless focus is already inside it.
  - `Window.Root` records `document.activeElement` when the window goes from closed to open. On close it returns focus from a microtask queued in its effect, so that it runs after any other window's activation focus, and only if the recorded element is still connected and focus is on the body or inside a managed frame.
  - The announcer is one visually hidden element rendered by the root. Messages are debounced by 400 ms and the text is cleared before it is set, so that a repeated message is announced again.
  - The frame handles the cycle key and `Escape` in `onKeyDown`. Keyboard moves and resizes go through `moveBy` and `resizeBy`.

---

### Task 6: Snap preview, layout, persistence, playground

**Files:** create `src/react/manager/SnapPreview.tsx`, `layoutSync.ts`, `dev/index.html`, `dev/main.tsx`, `dev/App.tsx`, `dev/styles.css`, `vite.config.ts`; modify `WindowManagerRoot.tsx`, `WindowRoot.tsx`, `manager/parts.ts`, `package.json` (a `dev` script); tests `tests/react/snap.test.tsx`, `tests/react/layout.test.tsx`.

- [ ] **Step 1: `snap.test.tsx`.** Root with `snap={{ zones: true }}`.
  - Dragging a window so the pointer is within 12 px of the boundary's left edge renders `WindowManager.SnapPreview` with `data-zone="left"` and a box equal to the left half. Moving away removes it. Releasing inside the zone snaps the window to the left half and removes the preview.
  - The pointer at the top edge gives `data-zone="maximize"` and a box equal to the boundary.
  - Without `zones`, no preview ever renders.
  - With `snap={{ windows: true }}`, dragging a window to within 5 px of another's edge puts the two flush.
  - A per-window `snap={false}` turns snapping off for that window only.
- [ ] **Step 2: `layout.test.tsx`.**
  - `onLayoutChange` is called once after a committed drag, with a layout whose entry for the window has the new rectangle, and not at all during the drag.
  - `defaultLayout` places a window at the layout's rectangle instead of its `defaultPosition`.
  - Controlled `layout`: after the parent passes a new layout object, the windows move to it.
  - `persist={{ key: "desk" }}`: after a drag, `localStorage.getItem("desk")` parses to a layout with the new rectangle. Unmounting everything and mounting it again shows the window at the saved rectangle before the first paint (assert in a layout effect of a sibling). A saved layout wins over `defaultLayout`; a controlled `layout` wins over the saved one.
  - `persist={{ key: "desk", version: 2 }}` ignores a layout saved with version 1.
  - A custom `storage` object is used instead of `localStorage`.
  - A storage whose `getItem` returns `"{not json"`, and one whose `getItem` and `setItem` throw: the manager renders and works, nothing is thrown, and `console.error` is not called. (Review Focus 5)
  - `onRectChange` is called on each frame of a drag; `onRectChangeEnd` once at the end.
- [ ] **Step 3: Implement.** Notes:
  - The saved layout is read in the root's layout effect and applied with `setLayout`. Children's effects run first, so already-registered windows are updated in the same commit, and later ones pick their entry up when they register.
  - One store subscription computes `getLayout()` after each state change and compares it with the last one by its JSON text. A difference calls `onLayoutChange` and writes to storage. It starts after the initial read.
  - Storage access is wrapped: any exception is swallowed, with a `console.warn` in development only.
- [ ] **Step 4: The playground.** `pnpm dev` serves `dev/`: a desktop with a taskbar built from `useWindows()`, three windows with title bars, all eight resize handles, minimize, maximize and close buttons, snap zones with a preview, a keyboard-reachable move and resize menu built from `useWindow()`, and persistence on. Plain CSS in `dev/styles.css`, with transitions wrapped in `prefers-reduced-motion`. It is a development tool, not the public demo: keep it small and readable, since the docs will lift examples from it.
- [ ] **Step 5:** `pnpm check` passes. Set both size limits to the measured size plus 10 % and report the numbers. The spec's target for the React entry (core included) is 8 kB min+gzip: if the measured size is above it, report by how much and which parts weigh most, and do not cut features to reach it.

---

### Task 7: The client boundary, proven in a Next.js app

Added on 2026-12-20 after an experiment (`.superpowers/sdd/2026-12-20-v1-plan-2-react-layer/rsc-spike-report.md`, summarized in the spec under Server rendering): with the whole React entry as one `"use client"` file, `<WindowManager.Root>` written in a Server Component fails in Next.js 16 and 14. A directive-free entry that re-exports namespaces from client modules works.

**Files:** modify `tsdown.config.ts`, `src/index.ts`, `scripts/check-dist.mjs`, `.size-limit.json`, `.github/workflows/ci.yml`, `package.json`, `eslint.config.js`, `.prettierignore`, `.gitignore`; create `src/react/client.ts` if the build needs one module to hang the directive on, `tests/next/` (the fixture app) and `scripts/check-next.mjs`.

- [ ] **Step 1: The entry shape.** `dist/index.js` has no directive and contains only re-exports: `WindowManager` and `Window` as namespaces, the hooks, `createWindowManager`, `parseLayout`. Every file it re-exports a part or a hook from starts with `"use client";`. All React code shares one module instance of the context (a part imported through the namespace and a hook imported by name must see the same context). `dist/core/index.js` and what it imports contain neither the directive nor `react`. How this is achieved with the installed tsdown (extra entries, a chunk naming rule, a banner per chunk, or unbundled output) is yours to find out from its documentation; the source should stay as close as possible to what it is.
- [ ] **Step 2: `scripts/check-dist.mjs`** asserts the shape: the entry has no directive; starting from the entry, every module that the entry re-exports a part or hook from starts with the directive; no file reachable from `dist/core/index.js` has the directive or imports `react`; the declaration files exist and `import { WindowManager, Window, useWindow } from` the package type-checks in a scratch consumer file (`moduleResolution: "bundler"` and `"nodenext"`). Prove it can fail: put the directive on the entry in a copy of `dist` and see the check fail; remove it from a client module in a copy and see it fail.
- [ ] **Step 3: The fixture.** `tests/next/` is a minimal Next.js App Router app with its own `package.json` (not part of the root install, not a workspace member): the current stable Next.js and React, TypeScript, nothing else. It installs this package from a tarball made by `pnpm pack`. Routes:
  - `/server`: a Server Component page (no directive) that renders a boundary with one open window (title bar, title, close button, a resize handle) and a trigger, using `<WindowManager.Root>` and `<Window.Root>` directly.
  - `/client`: the same tree inside a `"use client"` component.
  - `/layout-on-server`: a Server Component that calls `parseLayout` on a literal and passes the result as `defaultLayout`.
- [ ] **Step 4: `scripts/check-next.mjs`** (Node standard library only): builds the package, packs it into a temporary directory, installs the fixture's dependencies with the tarball, runs `next build` with telemetry off, starts `next start` on a free port, requests the three routes, and fails unless each answers 200 and its HTML contains the trigger button and the boundary element. It then stops the server it started (by the child process it holds, never by name) and removes the temporary directory, also on failure. Build warnings that mention the package fail the check. `pnpm check:next` runs it; it is not part of `pnpm check` (it needs the network and takes minutes).
- [ ] **Step 5: In a real browser.** One Playwright test (plain `playwright` from the root dev dependencies, run by `check-next.mjs` after the requests succeed) opens `/server`, waits for the window to appear after hydration, drags it by its title bar and asserts it moved, and asserts the page logged no error and no hydration warning.
- [ ] **Step 6: CI.** A third job, `next`, on Node 24: install, Playwright Chromium with system dependencies, `pnpm check:next`. Actions pinned by SHA.
- [ ] **Step 7: Verify.** `pnpm check` and `pnpm check:next` pass. Report the Next.js and React versions, the build's output files and which carry the directive, the sizes before and after the change of shape, and anything about tsdown that differed from what this task assumes.

---

## Self-review

- The client boundary (T7): the entry shape that makes compound parts usable from Server Components, with a real Next.js build as the proof.
- Spec coverage: surfaces and the single-surface rule (T2), portaled frames, CSS variables and the fast path (T3, T4), pointer handling, scale, threshold, Escape (T4), keyboard, single-pointer alternatives, F6, announcements, focus (T3, T5), state attributes and the `render` prop (T2, T3), open, closed and minimized rendering (T3), controlled and uncontrolled props and precedence (T3, T6), snapping and the preview (T6), persistence (T6), server rendering and hydration (T2, T3), React 18 and 19 (T1).
- Not in this plan, by design: the repository files, the release workflow and the rename (plan 3); the public demo and docs site and the README (their own designs).
- Auto-sizing a window to its content (the old `updateSizeWithContent`) is not in v1. The migration guide in plan 3 says so.

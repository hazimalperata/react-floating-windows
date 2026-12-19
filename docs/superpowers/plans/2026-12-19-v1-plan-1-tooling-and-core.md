# v1, plan 1 of 3: tooling and core

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 0.x tooling and source with a tested, framework-free window manager core published at `<package>/core`.

**Architecture:** Pure geometry functions take rectangles and return rectangles. A store built on them (`createWindowManager`) owns the window registry, order, focus, stages, gestures and the layout. No React and no DOM access anywhere in this plan; the React layer is plan 2.

**Tech Stack:** pnpm 12, TypeScript 6.0.x, tsdown 0.23 (ESM only), Vitest 5 (Node), ESLint 10 + typescript-eslint 8, Prettier 3.

**Spec:** `docs/superpowers/specs/2026-12-19-v1-redesign-design.md`

Plans 2 (React layer) and 3 (repository files and release) are written after this one lands, because they build on the interfaces this plan produces.

## Global Constraints

- Zero runtime dependencies. `dependencies` in `package.json` stays empty.
- TypeScript stays on `~6.0`. Do not install TypeScript 7 (typescript-eslint 8 supports `<6.1.0`).
- Node `>=22.18`. ESM only, no CJS output.
- Nothing under `src/core` may import React, touch `window`, `document`, `localStorage`, or use DOM types. Plain numbers and objects only.
- State returned by `getSnapshot()` is immutable: a change produces new objects, an action that changes nothing produces no new snapshot and no notification.
- English everywhere: code, comments, test names, commit messages. Comments say why, not what.
- Free tools only.
- Before using a tool's config option, check the installed version's own docs (`node_modules/<pkg>/README.md`, its `--help`, or its website). Versions here were current on 2026-12-19 and option names move between releases.
- Implementers do not commit, push or tag. The controller commits after review.
- This machine is Windows with Git Bash. Write multi-line files with the file-writing tool, not heredocs. Read a command's own exit code, not the exit code of a pipe.

## Review Focus

Inputs the spec implies but does not spell out. Each has a test in the task that owns the code.

1. Bounds that are `0 x 0` (surface not measured yet, or hidden with `display: none`): windows keep their size and position, nothing becomes `NaN` or negative. (Task 2 clamp, Task 4 placement)
2. Non-finite or negative numbers from a consumer (`moveTo(id, { x: NaN, y: 0 })`, `resizeTo` with `-10`): the call is ignored, state is unchanged. (Task 4)
3. A saved layout that is malformed, from an older version, or edited by hand, with missing fields or coordinates far outside the bounds: rejected as a whole or clamped, never applied raw. (Task 5)
4. Actions on an id that was never registered, and closing or unregistering a window in the middle of a gesture: no throw, the gesture ends cleanly. (Task 4, Task 5)
5. Limits that contradict each other (`minSize` larger than `maxSize`, `minSize` larger than the bounds): `minSize` wins and the window stays at the top-left of the bounds. (Task 2)

---

## File structure

```
package.json, pnpm-lock.yaml, tsconfig.json, tsdown.config.ts, vitest.config.ts,
eslint.config.js, .prettierrc, .prettierignore, .editorconfig, .gitattributes, .gitignore
.github/workflows/ci.yml
src/core/
  types.ts            shared types and defaults
  geometry/resolve.ts lengths and "center" to pixels
  geometry/clamp.ts   size limits and keeping a rectangle in bounds
  geometry/resize.ts  resizing from one of eight directions
  geometry/snap.ts    snapping to edges, grid and other windows
  geometry/zones.ts   drop targets at the edges and their rectangles
  geometry/arrange.ts cascade and tile
  layout.ts           Layout type, parseLayout
  store.ts            createWindowManager
  index.ts            the public surface of <package>/core
tests/core/           one test file per source file
```

Removed in Task 1: `yarn.lock`, `.pnp.cjs`, `.pnp.loader.mjs`, `agent.md`, `.npmignore`, `tsup.config.ts`, `vite.config.ts`, `tsconfig.app.json`, `tsconfig.node.json`, `dev/`, `public/`, and everything under `src/` (the 0.x code is replaced, not migrated).

---

### Task 1: Tooling

**Files:** create or rewrite every file in the first two lines of the tree above, plus `src/core/types.ts`, `src/core/index.ts`, `tests/core/types.test.ts`. Delete the files listed under "Removed".

**Produces:** the scripts below, and `src/core/types.ts` exactly as given, which every later task imports.

- [ ] **Step 1: Remove the old tooling and source.** Delete the files listed under "Removed". Set `git config core.autocrlf false` in this repository (local config only).

- [ ] **Step 2: Rewrite `package.json`.** Keep `name`, `version`, `description`, `author`, `license`, `repository`, `bugs`, `homepage`, `keywords`. Set:
  - `"type": "module"`, `"sideEffects": false`, `"packageManager": "pnpm@<current 12.x>"`, `"engines": { "node": ">=22.18" }`
  - `"files": ["dist"]`
  - `"exports": { "./core": { "types": "./dist/core/index.d.ts", "default": "./dist/core/index.js" }, "./package.json": "./package.json" }` (adjust file names to what tsdown actually emits; plan 2 adds `"."`). Remove `main`, `module`, `types`.
  - `peerDependencies`: `react` and `react-dom` at `^18.0.0 || ^19.0.0`, both marked optional in `peerDependenciesMeta` (the core entry needs neither).
  - scripts: `build` (`tsdown`), `test` (`vitest run`), `test:watch` (`vitest`), `lint` (`eslint .`), `format` (`prettier --write .`), `format:check` (`prettier --check .`), `typecheck` (`tsc --noEmit`), `check:package` (`publint` and `attw --pack . --profile esm-only`), `check` (lint, format:check, typecheck, test, build, check:package, in that order, stopping at the first failure).
  - devDependencies: `typescript@~6.0`, `tsdown`, `vitest`, `eslint`, `@eslint/js`, `typescript-eslint`, `globals`, `prettier`, `publint`, `@arethetypeswrong/cli`, `@types/node`. Nothing React-related yet.

- [ ] **Step 3: Config files.**
  - `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `moduleResolution: "bundler"`, `module: "esnext"`, `target: "es2022"`, `lib: ["ES2022"]` (no DOM, so the core cannot use DOM types by accident), `noEmit`, `skipLibCheck`, `types: ["node"]`. Include `src`, `tests` and the config files. Imports are extensionless.
  - `tsdown.config.ts`: entry `{ "core/index": "src/core/index.ts" }`, format `esm`, declarations on, `clean`, platform `neutral`.
  - `vitest.config.ts`: one project named `core`, environment `node`, include `tests/core/**/*.test.ts`.
  - `eslint.config.js`: flat config, `@eslint/js` recommended, `typescript-eslint` `recommendedTypeChecked` and `stylisticTypeChecked` with `projectService`, ignore `dist`.
  - `.prettierrc`: `{ "printWidth": 100, "trailingComma": "all" }`. `.prettierignore`: `dist`, `pnpm-lock.yaml`.
  - `.editorconfig`: utf-8, lf, final newline, trim trailing whitespace, 2 spaces, and no trimming in `*.md`.
  - `.gitattributes`: `* text=auto eol=lf`, and `binary` for png, webp, gif, ico.
  - `.gitignore`: `node_modules`, `dist`, `coverage`, `*.log`, `*.tsbuildinfo`, `.DS_Store`, `.idea`, `.vscode/*` except `extensions.json`, `*.local`, `__screenshots__`.

- [ ] **Step 4: Write `src/core/types.ts`** with exactly this content:

```ts
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;

/** A pixel count, or a percentage of the surface such as `"50%"`. */
export type Length = number | `${number}%`;
export type PositionValue = Length | "center";

export type ResizeDirection =
  | "top"
  | "right"
  | "bottom"
  | "left"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type SnapZone =
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

/** Where a dragged window lands if it is released now. */
export type DropTarget = SnapZone | "maximize";

export type Stage = "normal" | "minimized" | "maximized" | "snapped";
export type RestingStage = Exclude<Stage, "minimized">;

export type KeepInBounds = "full" | "titlebar";

export type SizeLimits = { minSize: Size; maxSize: Size; aspectRatio?: number };

export type SnapOptions = {
  edges: boolean;
  grid: number | null;
  windows: boolean;
  zones: boolean;
  threshold: number;
};

export const DEFAULT_MIN_SIZE: Size = { width: 120, height: 80 };
export const DEFAULT_MAX_SIZE: Size = { width: Infinity, height: Infinity };
export const DEFAULT_GRAB_AREA: Size = { width: 64, height: 32 };
export const DEFAULT_CASCADE_OFFSET = 32;
export const DEFAULT_SNAP: SnapOptions = {
  edges: false,
  grid: null,
  windows: false,
  zones: false,
  threshold: 12,
};
```

`src/core/index.ts` re-exports everything from `./types`. Later tasks add their own exports to it.

- [ ] **Step 5: A first test,** `tests/core/types.test.ts`: `DEFAULT_SNAP.threshold` is `12` and `DEFAULT_MIN_SIZE` equals `{ width: 120, height: 80 }`. Its purpose is to prove the test runner is wired.

- [ ] **Step 6: CI.** `.github/workflows/ci.yml`: on push to `main` and on pull requests; `permissions: contents: read`; concurrency group per ref with cancel-in-progress; one job on `ubuntu-latest` with a Node matrix of 22 and 24; steps: checkout, pnpm setup, setup-node with pnpm cache, `pnpm install --frozen-lockfile`, `pnpm check`. Use the current major of each action (`actions/checkout`, `pnpm/action-setup`, `actions/setup-node`), pinned by full commit SHA with the version in a trailing comment. Look the SHAs up read-only, for example `gh api repos/actions/checkout/commits/<tag> --jq .sha`.

- [ ] **Step 7: Verify.** Run `pnpm install`, then `pnpm check`. Expected: every step passes, `dist/core/index.js` and `dist/core/index.d.ts` exist, publint and attw report no errors. Report the exact versions installed.

---

### Task 2: Lengths, clamping and resizing

**Files:** create `src/core/geometry/resolve.ts`, `clamp.ts`, `resize.ts`; tests `tests/core/resolve.test.ts`, `clamp.test.ts`, `resize.test.ts`; add exports to `src/core/index.ts`.

**Consumes:** `src/core/types.ts`.

**Produces:**

```ts
// resolve.ts
export function resolveLength(value: Length, total: number): number;
export function resolvePosition(value: PositionValue, total: number, size: number): number;
// clamp.ts
export function normalizeLimits(limits?: Partial<SizeLimits>): SizeLimits; // fills defaults; where min > max, max is raised to min
export function clampSize(size: Size, limits: SizeLimits): Size;
export function clampRect(rect: Rect, bounds: Size, mode: KeepInBounds, limits: SizeLimits, grab?: Size): Rect;
// resize.ts
export function resizeRect(start: Rect, direction: ResizeDirection, delta: Point, limits: SizeLimits, bounds?: Size): Rect;
```

Write each test file first, watch it fail, then implement. `L` below is `normalizeLimits()` (min `120 x 80`, no max) and `B` is `{ width: 800, height: 600 }`.

- [ ] **Step 1: `resolve.test.ts`**

| Call | Result |
| --- | --- |
| `resolveLength(120, 800)` | `120` |
| `resolveLength("25%", 800)` | `200` |
| `resolveLength("abc%" as Length, 800)` | `0` |
| `resolvePosition("center", 800, 300)` | `250` |
| `resolvePosition("50%", 800, 300)` | `400` |
| `resolvePosition(40, 800, 300)` | `40` |

- [ ] **Step 2: `clamp.test.ts`**

| Case | Call | Result |
| --- | --- | --- |
| size below min | `clampSize({ width: 50, height: 50 }, L)` | `{ width: 120, height: 80 }` |
| size above max | `clampSize({ width: 900, height: 100 }, normalizeLimits({ maxSize: { width: 500, height: 500 } }))` | `{ width: 500, height: 100 }` |
| min larger than max | `clampSize({ width: 10, height: 10 }, normalizeLimits({ minSize: { width: 300, height: 200 }, maxSize: { width: 100, height: 100 } }))` | `{ width: 300, height: 200 }` |
| aspect ratio 2 | `clampSize({ width: 400, height: 999 }, normalizeLimits({ aspectRatio: 2 }))` | `{ width: 400, height: 200 }` |
| full, left overflow | `clampRect({ x: -20, y: 10, width: 200, height: 100 }, B, "full", L)` | `x: 0, y: 10`, size unchanged |
| full, bottom-right overflow | `clampRect({ x: 700, y: 550, width: 200, height: 100 }, B, "full", L)` | `x: 600, y: 500` |
| full, wider than bounds | `clampRect({ x: 50, y: 50, width: 1000, height: 100 }, B, "full", L)` | `{ x: 0, y: 50, width: 800, height: 100 }` |
| full, bounds smaller than min | `clampRect({ x: 30, y: 30, width: 200, height: 100 }, { width: 100, height: 50 }, "full", L)` | `{ x: 0, y: 0, width: 120, height: 80 }` |
| titlebar, far left and above | `clampRect({ x: -500, y: -40, width: 200, height: 100 }, B, "titlebar", L)` | `x: -136, y: 0` |
| titlebar, far right and below | `clampRect({ x: 900, y: 900, width: 200, height: 100 }, B, "titlebar", L)` | `x: 736, y: 568` |
| unmeasured bounds | `clampRect({ x: 40, y: 40, width: 200, height: 100 }, { width: 0, height: 0 }, "full", L)` | the rectangle unchanged |
| inside already | a rectangle fully inside | deep-equal to the input |

`titlebar` keeps `grab.width` of the window's width inside horizontally, and its top between `0` and `bounds.height - grab.height`. Default `grab` is `DEFAULT_GRAB_AREA`.

- [ ] **Step 3: `resize.test.ts`.** Start rectangle `S = { x: 100, y: 100, width: 300, height: 200 }`. The edge opposite the one being dragged never moves.

| Direction | Delta | Extra | Result |
| --- | --- | --- | --- |
| `right` | `{ x: 50, y: 0 }` | | `{ x: 100, y: 100, width: 350, height: 200 }` |
| `left` | `{ x: 50, y: 0 }` | | `{ x: 150, y: 100, width: 250, height: 200 }` |
| `left` | `{ x: 250, y: 0 }` | | `{ x: 280, y: 100, width: 120, height: 200 }` |
| `top` | `{ x: 0, y: 150 }` | | `{ x: 100, y: 220, width: 300, height: 80 }` |
| `top-left` | `{ x: -20, y: -30 }` | | `{ x: 80, y: 70, width: 320, height: 230 }` |
| `bottom-right` | `{ x: -500, y: -500 }` | | `{ x: 100, y: 100, width: 120, height: 80 }` |
| `right` | `{ x: 1000, y: 0 }` | max width 500 | width `500` |
| `right` | `{ x: 1000, y: 0 }` | bounds `B` | width `700` |
| `left` | `{ x: -500, y: 0 }` | bounds `B` | `x: 0, width: 400` |
| `top` | `{ x: 0, y: -500 }` | bounds `B` | `y: 0, height: 300` |
| `bottom` | `{ x: 0, y: 1000 }` | bounds `B` | height `500` |
| `right` | `{ x: 100, y: 0 }` | ratio 2 | `{ x: 100, y: 100, width: 400, height: 200 }` |
| `bottom` | `{ x: 0, y: 50 }` | ratio 2 | `{ x: 100, y: 100, width: 500, height: 250 }` |
| `bottom-right` | `{ x: 100, y: 10 }` | ratio 2 | width `400`, height `200` |
| `top-left` | `{ x: -100, y: 0 }` | ratio 2 | `{ x: 0, y: 100, width: 400, height: 200 }` |
| `right` | `{ x: 1000, y: 0 }` | ratio 2, bounds `B` | width `700`, height `350` |
| `right` | `{ x: 0, y: 0 }` | | deep-equal to `S` |

With an aspect ratio, width drives for horizontal and corner directions and height drives for `top` and `bottom`. On an edge drag the other dimension grows away from the top-left corner. On a corner drag the opposite corner stays fixed.

- [ ] **Step 4:** `pnpm check` passes.

---

### Task 3: Snapping, drop zones and arrangement

**Files:** create `src/core/geometry/snap.ts`, `zones.ts`, `arrange.ts`; tests `tests/core/snap.test.ts`, `zones.test.ts`, `arrange.test.ts`; add exports to `src/core/index.ts`.

**Consumes:** `src/core/types.ts`. Independent of Task 2.

**Produces:**

```ts
// snap.ts
export type SnapContext = { bounds: Size; others: readonly Rect[]; options: SnapOptions };
export function snapMove(rect: Rect, ctx: SnapContext): Rect;
export function snapResize(rect: Rect, direction: ResizeDirection, ctx: SnapContext): Rect;
// zones.ts
export function dropTargetAt(pointer: Point, bounds: Size, threshold: number): DropTarget | null;
export function zoneRect(zone: SnapZone, bounds: Size): Rect;
// arrange.ts
export function cascadePosition(index: number, size: Size, bounds: Size, offset: number): Point;
export function tileRects(count: number, bounds: Size, gap?: number): Rect[];
```

`B` is `{ width: 800, height: 600 }`, threshold is `12`, and `opts(...)` spreads over `DEFAULT_SNAP`.

- [ ] **Step 1: `snap.test.ts`, moving.** Rules: each axis is decided on its own. A surface edge or another window's edge within the threshold wins, the nearest one if there are several. If none is in range and a grid is set, the axis rounds to the grid. Another window's edges only attract when the two windows overlap on the other axis or are within the threshold of each other on it.

| Options | Others | Rect | Result |
| --- | --- | --- | --- |
| all off | | `{ x: 7, y: 7, width: 200, height: 100 }` | deep-equal to the input |
| `edges` | | `{ x: 7, y: 300, width: 200, height: 100 }` | `x: 0` |
| `edges` | | `{ x: 595, y: 495, width: 200, height: 100 }` | `x: 600, y: 500` |
| `edges` | | `{ x: 20, y: 300, width: 200, height: 100 }` | unchanged |
| `grid: 20` | | `{ x: 33, y: 47, width: 200, height: 100 }` | `x: 40, y: 40` |
| `edges`, `grid: 20` | | `{ x: 7, y: 47, width: 200, height: 100 }` | `x: 0, y: 40` |
| `windows` | `{ x: 300, y: 100, width: 200, height: 200 }` | `{ x: 508, y: 150, width: 100, height: 100 }` | `x: 500` |
| `windows` | same | `{ x: 195, y: 150, width: 100, height: 100 }` | `x: 200` |
| `windows` | same | `{ x: 508, y: 106, width: 100, height: 100 }` | `x: 500, y: 100` |
| `windows` | same | `{ x: 508, y: 400, width: 100, height: 100 }` | unchanged |

- [ ] **Step 2: `snap.test.ts`, resizing.** Only the edges that the direction moves can snap, and the opposite edges stay where they are.

| Options | Others | Direction | Rect | Result |
| --- | --- | --- | --- | --- |
| `windows` | `{ x: 400, y: 100, width: 200, height: 200 }` | `right` | `{ x: 100, y: 100, width: 293, height: 200 }` | width `300` |
| `grid: 20` | | `bottom-right` | `{ x: 100, y: 100, width: 293, height: 187 }` | width `300`, height `180` |
| `edges` | | `left` | `{ x: 7, y: 100, width: 300, height: 200 }` | `x: 0, width: 307` |
| `edges` | | `right` | `{ x: 7, y: 100, width: 300, height: 200 }` | unchanged |

- [ ] **Step 3: `zones.test.ts`.** The left and right edges are checked first. Within them the top quarter of the height gives a top corner, the bottom quarter a bottom corner, and the middle the half. Otherwise the top edge gives `"maximize"`. The bottom edge gives nothing.

| Pointer | `dropTargetAt(pointer, B, 12)` |
| --- | --- |
| `{ x: 5, y: 300 }` | `"left"` |
| `{ x: 5, y: 100 }` | `"top-left"` |
| `{ x: 5, y: 500 }` | `"bottom-left"` |
| `{ x: 795, y: 300 }` | `"right"` |
| `{ x: 795, y: 10 }` | `"top-right"` |
| `{ x: 400, y: 5 }` | `"maximize"` |
| `{ x: 400, y: 300 }` | `null` |
| `{ x: 400, y: 598 }` | `null` |

| Zone | Bounds | `zoneRect` |
| --- | --- | --- |
| `left` | `B` | `{ x: 0, y: 0, width: 400, height: 600 }` |
| `right` | `B` | `{ x: 400, y: 0, width: 400, height: 600 }` |
| `top-right` | `B` | `{ x: 400, y: 0, width: 400, height: 300 }` |
| `bottom-left` | `B` | `{ x: 0, y: 300, width: 400, height: 300 }` |
| `left` and `right` | `801 x 601` | widths `400` and `401`, the right one starting at `x: 400`, so the two halves leave no gap |

- [ ] **Step 4: `arrange.test.ts`.**

| Call | Result |
| --- | --- |
| `cascadePosition(0, { width: 400, height: 300 }, B, 32)` | `{ x: 32, y: 32 }` |
| `cascadePosition(1, ...)` | `{ x: 64, y: 64 }` |
| `cascadePosition(9, ...)` | `{ x: 32, y: 32 }` (nine steps fit, the tenth wraps) |
| `cascadePosition(0, { width: 900, height: 700 }, B, 32)` | `{ x: 0, y: 0 }` |
| `tileRects(0, B)` | `[]` |
| `tileRects(1, B)` | one rectangle equal to the bounds |
| `tileRects(2, B)` | two `400 x 600`, at `x: 0` and `x: 400` |
| `tileRects(3, B)` | two `400 x 300` on the first row, one `800 x 300` at `y: 300` |
| `tileRects(4, B)` | four `400 x 300` |
| `tileRects(2, B, 10)` | `{ x: 0, y: 0, width: 395, height: 600 }` and `{ x: 405, y: 0, width: 395, height: 600 }` |

Columns are `ceil(sqrt(count))`, rows are `ceil(count / columns)`, and the last row stretches to fill the width.

- [ ] **Step 5:** `pnpm check` passes.

---

### Task 4: The store: registry, order, focus, stages, geometry

**Files:** create `src/core/store.ts`, `src/core/layout.ts` (types only in this task); test `tests/core/store.test.ts`; add exports to `src/core/index.ts`.

**Consumes:** everything Tasks 2 and 3 produce.

**Produces:**

```ts
// layout.ts
export type LayoutEntry = {
  open: boolean;
  rect: Rect;
  stage: Stage;
  zone: SnapZone | null;
  restoreRect: Rect | null;
  prevStage: RestingStage | null;
};
export type Layout = { version: number; windows: Record<string, LayoutEntry>; order: string[] };

// store.ts
export type WindowConfig = {
  id: string;
  title?: string;
  open?: boolean;                                    // default false
  position?: { x: PositionValue; y: PositionValue }; // omitted: cascade
  size: { width: Length; height: Length };
  minSize?: Size;
  maxSize?: Size;
  aspectRatio?: number;
  alwaysOnTop?: boolean;
  snap?: Partial<SnapOptions> | false;               // per-window override; false turns snapping off
};
export type WindowState = {
  id: string;
  title: string | undefined;
  open: boolean;
  placed: boolean;        // false until the bounds are known and the first position is resolved
  rect: Rect;             // the committed rectangle; during a gesture the live one comes from getRect
  stage: Stage;
  zone: SnapZone | null;
  restoreRect: Rect | null;
  prevStage: RestingStage | null;
  alwaysOnTop: boolean;
};
export type GestureState = {
  id: string;
  kind: "move" | "resize";
  direction: ResizeDirection | null;
  dropTarget: DropTarget | null;
};
export type ManagerState = {
  windows: Readonly<Record<string, WindowState>>;
  ids: readonly string[];   // registration order, used for cycling
  order: readonly string[]; // back to front; alwaysOnTop windows come after all others
  activeId: string | null;
  bounds: Size;
  gesture: GestureState | null;
};
export type ManagerOptions = {
  keepInBounds?: KeepInBounds;   // default "full"
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  layout?: Layout;               // applied to windows as they register
  layoutVersion?: number;        // default 1
};
export type Gesture = { update(pointer: Point): void; commit(): void; cancel(): void };
export type WindowManager = {
  getSnapshot(): ManagerState;
  subscribe(listener: () => void): () => void;
  getRect(id: string): Rect | undefined;
  subscribeRect(id: string, listener: (rect: Rect) => void): () => void;
  register(config: WindowConfig): () => void;
  configure(id: string, patch: Partial<Pick<WindowConfig, "title" | "minSize" | "maxSize" | "aspectRatio" | "alwaysOnTop" | "snap">>): void;
  setOptions(patch: Omit<ManagerOptions, "layout" | "layoutVersion">): void;
  setBounds(bounds: Size): void;
  open(id: string): void;
  close(id: string): void;
  toggle(id: string): void;
  activate(id: string): void;
  minimize(id: string): void;
  maximize(id: string): void;
  toggleMaximize(id: string): void;
  snap(id: string, zone: SnapZone): void;
  restore(id: string): void;
  moveTo(id: string, point: Point): void;
  moveBy(id: string, delta: Point): void;
  resizeTo(id: string, size: Size): void;
  resizeBy(id: string, delta: Size): void;
  setRect(id: string, rect: Rect): void;
  // Task 5 adds: beginGesture, cascade, tile, activateNext, activatePrevious, getLayout, setLayout
};
export function createWindowManager(options?: ManagerOptions): WindowManager;
```

Behaviour the tests pin down. `B` is `{ width: 800, height: 600 }`. A helper `setup(...configs)` creates a manager, calls `setBounds(B)` and registers the configs.

- [ ] **Step 1: Tests for registry and placement.**
  - Registering `{ id: "a", size: { width: 400, height: 300 }, position: { x: "center", y: "center" } }` after `setBounds(B)` gives `rect` `{ x: 200, y: 150, width: 400, height: 300 }`, `placed: true`, `open: false`, `stage: "normal"`.
  - Size `{ width: "50%", height: "50%" }` with position `{ x: "25%", y: 0 }` gives `{ x: 200, y: 0, width: 400, height: 300 }`.
  - Two windows of `400 x 300` with no position are placed at `{ x: 32, y: 32 }` and `{ x: 64, y: 64 }`.
  - Registering before any `setBounds` gives `placed: false`. After `setBounds(B)` the same window is `placed: true` with its position resolved against `B`. (Review Focus 1)
  - `setBounds({ width: 0, height: 0 })` on placed windows leaves every rectangle as it was.
  - Registering an id twice throws `Error` whose message contains the id.
  - The function returned by `register` removes the window from `windows`, `ids` and `order`. Registering the same id again restores its last rectangle, stage and open state instead of the config's defaults.
  - Every action called with an unknown id returns without throwing and without notifying. (Review Focus 4)

- [ ] **Step 2: Tests for order and focus.**
  - With `a`, `b`, `c` registered and opened in that order: `order` is `["a", "b", "c"]`, `activeId` is `"c"`.
  - `activate("a")` gives `order` `["b", "c", "a"]`, `activeId` `"a"`. Calling it again notifies nobody and returns the same snapshot object.
  - `close("a")` gives `activeId` `"c"`. Closing the last open window gives `activeId` `null`.
  - `activate` on a closed or minimized window does nothing.
  - With `b` registered as `alwaysOnTop`: after `activate("a")` the order still ends with `"b"`, and `activeId` is `"a"`.
  - `configure("a", { alwaysOnTop: true })` moves `a` into the top band.
  - `toggle` opens a closed window and closes an open one.

- [ ] **Step 3: Tests for stages.** Window `a` starts open at `R = { x: 100, y: 100, width: 300, height: 200 }`.
  - `maximize("a")`: `rect` equals `{ x: 0, y: 0, width: 800, height: 600 }`, `stage: "maximized"`, `restoreRect` equals `R`. `restore("a")` returns `rect` to `R`, `stage: "normal"`, `restoreRect: null`.
  - `toggleMaximize` twice returns to `R`.
  - `snap("a", "left")`: `rect` `{ x: 0, y: 0, width: 400, height: 600 }`, `stage: "snapped"`, `zone: "left"`, `restoreRect` `R`. Then `snap("a", "right")` keeps `restoreRect` at `R`, and so does a `maximize` after that. `restore` returns to `R`.
  - `maximize` then `minimize`: `stage: "minimized"`, `prevStage: "maximized"`. `restore` gives `stage: "maximized"` with the full rectangle. A second `restore` gives `R`.
  - Minimizing the active window moves `activeId` to the topmost other open window, or `null`.
  - `open` on a minimized window restores it to `prevStage` and activates it.
  - `setBounds({ width: 1000, height: 700 })`: a maximized window's rectangle becomes the new bounds, and a window snapped `"right"` becomes `{ x: 500, y: 0, width: 500, height: 700 }`.
  - `setBounds({ width: 300, height: 250 })` with a normal window at `R`: the rectangle becomes `{ x: 0, y: 50, width: 300, height: 200 }`.
  - With `keepInBounds: "titlebar"` the same shrink gives `x: 100` and the size unchanged.

- [ ] **Step 4: Tests for programmatic geometry.**
  - `moveTo("a", { x: 900, y: -50 })` gives `x: 500, y: 0` under `"full"`.
  - `moveBy("a", { x: 10, y: -10 })` from `R` gives `x: 110, y: 90`.
  - `resizeTo("a", { width: 50, height: 50 })` gives `120 x 80`. `resizeBy("a", { width: 100, height: 0 })` from `R` gives width `400`.
  - `setRect` on a maximized window sets `stage: "normal"` and clears `restoreRect`.
  - `moveTo("a", { x: NaN, y: 0 })`, `resizeTo("a", { width: -10, height: 100 })` and `setRect` with `Infinity` change nothing and notify nobody. (Review Focus 2)
  - `configure("a", { minSize: { width: 350, height: 250 } })` grows the window at `R` to `350 x 250`.
  - A rectangle listener from `subscribeRect("a", fn)` is called with the new rectangle on `moveTo`, and not called for changes to another window. After its unsubscribe function runs it is not called again.
  - `subscribe` listeners are called once per action that changes state, and `getSnapshot()` returns a new object only then. `snapshot.windows.b` keeps its identity when only `a` changed.

- [ ] **Step 5: Implement** `layout.ts` (the two types) and `store.ts`. Notes on choices the signatures leave open:
  - Keep live rectangles in a map beside the snapshot. `getRect` reads the map. The snapshot's `rect` is the committed one.
  - An unregistered window's last `LayoutEntry` goes into a pending map keyed by id. `register` consumes a pending entry (from `options.layout` or from an earlier unregister) before falling back to the config.
  - The cascade index counts windows that were placed by cascading.
  - `close` keeps the window's rectangle and stage, so reopening returns it to the same place.

- [ ] **Step 6:** `pnpm check` passes.

---

### Task 5: The store: gestures, arrangement, cycling, layout

**Files:** modify `src/core/store.ts`, `src/core/layout.ts`; tests `tests/core/gesture.test.ts`, `tests/core/layout.test.ts`; add exports to `src/core/index.ts`.

**Consumes:** Task 4's store.

**Produces,** added to `WindowManager`:

```ts
beginGesture(id: string, kind: "move" | { resize: ResizeDirection }, pointer: Point): Gesture | null;
cascade(): void;
tile(gap?: number): void;
activateNext(): void;
activatePrevious(): void;
getLayout(): Layout;
setLayout(layout: Layout): void;
```

and in `layout.ts`:

```ts
export function parseLayout(value: unknown, version: number): Layout | null;
```

Pointers are in surface coordinates. The React layer applies the 3 px drag threshold before it calls `beginGesture`.

- [ ] **Step 1: `gesture.test.ts`, moving.** Window `a` open at `R = { x: 100, y: 100, width: 300, height: 200 }`, window `b` open at `{ x: 500, y: 100, width: 200, height: 200 }`.
  - `beginGesture("a", "move", { x: 150, y: 110 })` returns a gesture, activates `a`, and sets `gesture` in the snapshot to `{ id: "a", kind: "move", direction: null, dropTarget: null }`.
  - `update({ x: 170, y: 140 })`: `getRect("a")` is `x: 120, y: 130`, the snapshot's `rect` is still `R`, rectangle listeners were called once and state listeners were not.
  - `commit()`: the snapshot's `rect` is `x: 120, y: 130`, `gesture` is `null`, state listeners were called once.
  - `cancel()` after an update: `getRect("a")` is `R` again and `gesture` is `null`.
  - `beginGesture` returns `null` for an unknown id, a closed window, a minimized window, and while another gesture is running.
  - `moveTo("a", ...)`, `resizeTo("a", ...)` and `setRect("a", ...)` during `a`'s own gesture are ignored. The same calls on `b` work.
  - With `snap: { windows: true }`: moving `a` so its right edge is 5 px from `b`'s left edge puts `getRect("a").x` at `200`.
  - With `snap: { zones: true }`: `update({ x: 5, y: 300 })` sets `gesture.dropTarget` to `"left"` and notifies state listeners once; a further update inside the same zone does not notify them again. `commit()` then gives `stage: "snapped"`, `zone: "left"`, `rect` `{ x: 0, y: 0, width: 400, height: 600 }`, and `restoreRect` with the size `300 x 200`. An update to `{ x: 400, y: 5 }` followed by `commit()` gives `stage: "maximized"`.
  - Tear-off: `a` is maximized (so `restoreRect` is `R`). `beginGesture("a", "move", { x: 400, y: 10 })` then `update({ x: 400, y: 60 })` gives `stage: "normal"`, a live rectangle of size `300 x 200` whose `x` is `250` (the pointer keeps its relative place across the width: half way) and whose `y` is `50`.
  - `close("a")` during its gesture ends the gesture: `gesture` is `null`, and later `update` and `commit` calls do nothing. The same holds for unregistering `a`. (Review Focus 4)

- [ ] **Step 2: `gesture.test.ts`, resizing.**
  - `beginGesture("a", { resize: "right" }, { x: 400, y: 200 })` then `update({ x: 450, y: 200 })` gives a live width of `350`. `commit()` writes it to the snapshot.
  - `{ resize: "left" }` with the pointer dragged 500 px to the left stops at `x: 0` under `"full"`.
  - Resizing a snapped window sets `stage: "normal"` on the first update. `beginGesture` with a resize on a maximized window returns `null`.
  - `cancel()` restores the start rectangle.
  - With `snap: { grid: 20 }`, resizing `right` to a raw width of `293` gives `300`.

- [ ] **Step 3: `gesture.test.ts`, arrangement and cycling.**
  - `tile()` with three open windows gives them the three rectangles of `tileRects(3, B)` in `order`, with `stage: "normal"`. Closed and minimized windows are left alone.
  - `cascade()` places open windows at `cascadePosition(i, size, B, 32)` in `order`, keeping their sizes.
  - With `a`, `b`, `c` open and `c` active: `activateNext()` makes `a` active, then `b`, then `c`. `activatePrevious()` goes the other way. Closed and minimized windows are skipped. With no open window nothing happens.

- [ ] **Step 4: `layout.test.ts`.**
  - `getLayout()` returns `{ version: 1, windows, order }` with one entry per placed window, and `JSON.parse(JSON.stringify(layout))` deep-equals it.
  - Round trip: take a layout from a manager with one maximized, one snapped and one minimized window. Create a new manager with `{ layout }`, set the bounds, register the same configs. The new manager's `getLayout()` deep-equals the first.
  - `setLayout` on a running manager applies entries to registered windows, sets `order` from the layout with windows the layout does not mention kept on top in their previous order, and makes the topmost open, non-minimized window active.
  - Entries for ids that are not registered are kept and applied when that id registers.
  - A layout entry with `rect` `{ x: 5000, y: 5000, width: 300, height: 200 }` is clamped to `x: 500, y: 400` when applied. (Review Focus 3)
  - `parseLayout` returns `null` for: `null`, a string, `{}`, a wrong `version`, `windows` that is an array, an entry with a missing or non-finite `rect` field, an unknown `stage`, an unknown `zone`, an `order` containing a non-string. (Review Focus 3)
  - `parseLayout` accepts a valid layout and returns an object that deep-equals it, with unknown extra keys dropped.
  - `layoutVersion: 3` makes `getLayout().version` `3`, and `parseLayout(saved, 3)` accepts it while `parseLayout(saved, 1)` returns `null`.

- [ ] **Step 5: Implement.** Notes:
  - At `beginGesture`, cache the bounds, the limits and the rectangles of the other open, placed, non-minimized windows. `update` uses only cached values.
  - A drop target is only reported when zones are enabled for that window.
  - On `commit` with a drop target, `restoreRect` is the rectangle the window had before the gesture, or the torn-off size if it was torn off.

- [ ] **Step 6:** `pnpm check` passes. `src/core/index.ts` exports every type and function named in this plan, and nothing else.

---

## Self-review

- Spec coverage for this plan's part (tooling, core): order as a list with a top band, the two listener kinds, plain JSON state, clamping modes, eight-direction resize with limits and ratio, snapping to edges, grid and windows, zones, cascade, tile, stages and restore, layout with a version, re-clamp on bounds change, cascade as the default placement. Everything else in the spec belongs to plans 2 and 3.
- `ManagerState` here adds `ids` and `gesture` to the shape sketched in the spec, and `WindowState` adds `placed`, `title` and `prevStage`. The spec is updated to match.

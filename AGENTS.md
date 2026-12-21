# Guide for coding agents

react-floating-windows: a window manager for React. Floating, draggable, resizable, snappable, keyboard-accessible windows, as unstyled compound parts. A framework-free core in `src/core` holds the state and the geometry; a thin React layer in `src/react` draws it. TypeScript, ESM only, no runtime dependency. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing structure and [docs/adr](docs/adr) before reversing a decision.

## Commands

```sh
pnpm install
pnpm exec playwright install      # once: the browsers for the interaction tests
pnpm dev                          # the playground in dev/, importing from src/
pnpm check                        # everything below except check:next
pnpm lint
pnpm format:check                 # pnpm format writes
pnpm typecheck                    # library, core without DOM types, and examples/
pnpm test:core                    # tests/core, in Node
pnpm test:ssr                     # tests/ssr, in Node
pnpm test:scripts                 # tests/scripts: the release script, in Node
pnpm test:browser                 # tests/react in Chromium, Firefox and WebKit
pnpm build                        # tsdown, into dist/
pnpm check:dist                   # the client boundary and the exports of dist/
pnpm check:package                # publint, attw and the contents of the packed tarball
pnpm check:readme                 # README and docs/MIGRATION.md against examples/ and the code
pnpm size                         # size-limit
pnpm check:next                   # a Next.js app built from the packed tarball; network, minutes

cd site && pnpm install           # the documentation site is its own package
cd site && pnpm dev               # on port 4340
cd site && pnpm check             # generate, format, types, unit tests, facts, build, links, browser tests; needs the root built
```

CI runs everything in `pnpm check` from `lint` to `size` (that includes `test:scripts` and `check:readme`) on Node 22 and 24, the browser tests on React 18 and 19, and `check:next` as its own job. A pushed tag that starts with `v` starts `.github/workflows/release.yml`, so never push one unless the maintainer asked for it. It has two jobs: `build` runs `pnpm check` and `pnpm check:next` and packs the tarball, and `publish`, which installs nothing from the registry, publishes that tarball to npm and creates the GitHub release. A manual run of that workflow runs `build` only and publishes nothing. See [docs/RELEASING.md](docs/RELEASING.md).

The site in `site/` has its own `pnpm check`, which CI runs as the `site` job on every pull request and push (Chromium only). A push to `main` starts `.github/workflows/pages.yml`, which builds the site and publishes it to GitHub Pages, so a change to `main` is a change to the public site ([ADR 0007](docs/adr/0007-the-site-is-generated-from-the-readme.md)).

## Rules that are easy to break

1. **No React and no DOM in `src/core`.** The core must run in Node and under any renderer. An ESLint rule forbids importing React or `src/react`, and `tsconfig.core.json` checks it without the DOM types.
2. **No browser global during render or at module scope.** Not `window`, `document`, `localStorage` or `ResizeObserver`. The server renders these components and hydration must match. Read them in effects and listeners, or through `useSyncExternalStore` with a server snapshot (see `Viewport` in `src/react/manager/Surface.tsx`). Nothing checks this automatically: `tests/ssr` renders in Node, where these globals are missing, so many violations would throw there, but that is not a rule check. A reviewer must look.
3. **No React state update on a pointer move.** A gesture changes the window's live rectangle in the store, and the frame's rectangle listener writes CSS variables. Anything that needs the rectangle per frame uses `subscribeRect`, not state. A test counts the commits of a drag ([ADR 0002](docs/adr/0002-direct-dom-writes-during-gestures.md)).
4. **Every layout effect goes through `useIsomorphicLayoutEffect`.** React 18 warns about `useLayoutEffect` during server rendering. Nothing enforces it (no lint rule, test or script); a reviewer must look.
5. **Snapshots are immutable, and an action that changes nothing must not notify.** `useSyncExternalStore` compares snapshots by identity, so a copy that is equal still re-renders everyone. An action that changes nothing returns the same snapshot (`patchWindow` does this) and calls no listener; `tests/core/invariants.test.ts` checks it.
6. **The library sets only the inline styles a part needs to work, and no class names.** Position, transform, size, stacking, `pointer-events`, `touch-action` and the hidden live region are in; colors, borders, shadows and fonts are never in. The user's `className` and `style` are merged and the functional properties win (`lockedStyle` in `src/react/render.tsx`).
7. **No runtime dependency.** `dependencies` stays empty. `pnpm check:package` fails otherwise.
8. **`src/index.ts` carries no `"use client"` and re-exports only what it does today:** the two part namespaces, the three hooks, `createWindowManager`, `getWindow`, `parseLayout`, and the types. Geometry helpers and the `DEFAULT_*` constants come from `/core` only. The three client modules are listed in `tsdown.config.ts`. `pnpm check:dist` and `tests/ssr/exports.test.ts` enforce it ([ADR 0006](docs/adr/0006-unbundled-build-with-a-client-boundary.md)).
9. **Every text a user can see or hear comes from `labels`** (`src/react/labels.ts`), with an English default. That includes button names, the title bar's help and every announcement. Development warnings are for developers and start with `react-floating-windows:`.
10. **The old package name, `react-window-modals`, appears only where 0.x is discussed, checked or deprecated:** `CHANGELOG.md`, `docs/MIGRATION.md`, the migration section of `README.md`, `docs/RELEASING.md` (deprecating the old package), `docs/adr/0005-releases-from-a-tag.md`, this rule, and the legacy check in `scripts/check-readme.mjs`.
11. **Code in the README and in `docs/MIGRATION.md` is an example file.** A block of code is preceded by `<!-- example: examples/<file> -->` and must equal that file. Change the example, then the document. Two other markers exist: `<!-- snippet -->` (README and guide) for a few words of code that cannot be a file, to be kept to a minimum, and `<!-- legacy -->` (`docs/MIGRATION.md` only) for 0.x code that is shown and never run, which must import from the old package and must not mention the new one. `pnpm check:readme` checks it, along with links and part names.
12. **React stays within the Rules of React.** `eslint-plugin-react-hooks` 7 runs the compiler rules in `pnpm lint`: no ref reads or writes during render, no state set in an effect to derive a value.
13. **Documentation text is changed in `README.md` or `docs/MIGRATION.md`, never in `site/src/content/docs`.** Those pages are generated, are not committed, and are overwritten on every build. Which section makes which page is in `site/docs.map.mjs`. Every number the site shows comes from `site/src/landing/facts.ts`, and `site`'s `pnpm check` fails when its sizes differ from `pnpm size`.

## Where things are

| To change                                                       | Look in                                                                                                  |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Clamping, resizing, snapping, drop zones, tile and cascade      | `src/core/geometry/`                                                                                     |
| What an action does to the state (stages, order, active window) | `src/core/transitions.ts`, `src/core/store.ts`                                                           |
| The drag or resize in progress                                  | `src/core/gesture.ts`                                                                                    |
| The saved layout: format, reading it, writing it                | `src/core/layout.ts`                                                                                     |
| Checking options and input from outside                         | `src/core/validate.ts`                                                                                   |
| Reading a window's config, its limits and its first placement   | `src/core/meta.ts`                                                                                       |
| Listeners and live rectangles                                   | `src/core/emitter.ts`                                                                                    |
| The store's types and what each action promises                 | `src/core/manager-types.ts`                                                                              |
| Pointer handling, drag threshold, scale                         | `src/react/window/useGesture.ts`                                                                         |
| The frame element, its variables and its keys                   | `src/react/window/WindowFrame.tsx`                                                                       |
| Title bar keys, double click                                    | `src/react/window/WindowDragHandle.tsx`                                                                  |
| Window.Root props, registration and callbacks                   | `src/react/window/WindowRoot.tsx`                                                                        |
| Trigger, buttons, title and resize handles                      | `src/react/window/WindowTrigger.tsx`, `WindowButtons.tsx`, `WindowTitle.tsx`, `WindowResizeHandle.tsx`   |
| Exit and entry transitions, the minimize target                 | `src/react/window/presence.ts`, `src/react/window/minimizeTarget.ts`, `src/react/window/WindowFrame.tsx` |
| Where focus goes                                                | `src/react/window/useWindowFocus.ts`                                                                     |
| Announcements                                                   | `src/react/manager/Announcer.tsx`, `src/react/window/announceStage.ts`                                   |
| Texts a user sees or hears                                      | `src/react/labels.ts`                                                                                    |
| Root props, controlled and saved layout                         | `src/react/manager/WindowManagerRoot.tsx`, `src/react/manager/layoutSync.ts`                             |
| The surface and the snap preview                                | `src/react/manager/Surface.tsx`, `src/react/manager/SnapPreview.tsx`                                     |
| Data attributes and part state                                  | `src/react/window/attributes.ts`, `src/react/context.ts`                                                 |
| The `render` prop, `className` and `style` merging              | `src/react/render.tsx`                                                                                   |
| Hooks                                                           | `src/react/hooks.ts`                                                                                     |
| What the packages export                                        | `src/index.ts`, `src/core/index.ts`                                                                      |
| The build and its client boundary                               | `tsdown.config.ts`, `scripts/check-dist.mjs`                                                             |
| Code shown in the README                                        | `examples/`                                                                                              |
| The documentation site, its pages and its checks                | `site/` (the page map is `site/docs.map.mjs`, the generator `site/scripts/generate-docs.mjs`)            |

## Testing

- `tests/core` tests the store and the geometry in Node. Tables of cases are the norm for geometry. `tests/core/invariants.test.ts` runs seeded random action sequences and checks the rules of the store after every action.
- `tests/ssr` renders the parts and the examples on the server and checks the exports of both entries.
- `tests/react` runs in real browsers through Vitest Browser Mode and Playwright (Chromium, Firefox, WebKit). jsdom has no layout and no real pointer events, and the behavior here (dragging, scale, focus, clipping, the accessibility tree) is the browser's. `tests/react/a11y.test.tsx` runs axe-core.
- Run one file: `pnpm exec vitest run --project browser tests/react/gesture.test.tsx`, with `BROWSERS=chromium` in the environment to use one browser. For the core: `pnpm exec vitest run --project core tests/core/store.test.ts`.
- The examples in `examples/` are type-checked by `pnpm typecheck` and rendered by `tests/react/examples.test.tsx` and `tests/ssr/examples.test.tsx`. When you add one, add it to those.
- Fix a bug with a test that fails first. For pointer, focus or keyboard changes, also try it in `pnpm dev`: passing tests do not show that it feels right.

## Conventions

- English everywhere: code, comments, documents, commit messages.
- Comments say why, not what.
- Text a user can see or hear comes from `labels` (rule 9).
- Anything users will notice gets a line under **Unreleased** in `CHANGELOG.md`.
- TypeScript stays on 6.0.x; Dependabot is set not to raise it.
- A commit message is a plain imperative sentence.

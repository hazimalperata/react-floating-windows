# 1. A framework-free core and a thin React layer

Status: accepted, 2026-12-20

## Context

A window manager has to know about every window at once: their order, which one is active, what is maximized, what fits where, what to save. Version 0.x kept each window's state in its own component, with a small manager that held only the active id and z-index values. The manager could not see the windows' rectangles, every pointer move re-rendered React, and an arrangement could not be saved or restored as a whole.

## Decision

- **`react-floating-windows/core`** (`src/core`) is plain TypeScript. `createWindowManager()` returns a store that holds all windows, their order, focus, stages and layout, and runs gestures. The geometry (clamp, resize, snap, zones, tile, cascade) is pure functions. The core imports no React, no React DOM and nothing from `src/react` (an ESLint rule in `eslint.config.js`), and it is type-checked without the DOM types (`tsconfig.core.json`, part of `pnpm typecheck`).
- **`react-floating-windows`** (`src/react`, entry `src/index.ts`) is a thin layer of unstyled parts (`WindowManager.*`, `Window.*`) and three hooks. It renders elements, turns pointer and keyboard input into store calls, and connects the store to React with `useSyncExternalStore`.
- The package has no runtime dependency.

## Alternatives

| Option                                                                             | Why not                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hooks only, as in 0.x: state in a context and `useState` per window                | The manager still cannot see its windows, every move re-renders, and the layout cannot be saved as a whole.                                                   |
| One styled component                                                               | The library would ship a look that every user has to fight, and the parts could not be rearranged.                                                            |
| A state-machine library as a dependency (for example the floating panel of Zag.js) | Adds a runtime dependency. A library with its own stack of panels would compete with the manager's order, which the manager needs to own.                     |
| A core with adapters for several frameworks now                                    | More surface than one maintainer can keep correct, and React users gain nothing from it. The core is framework-free, so another adapter can be written later. |

## Consequences

- The React entry promises three values from the core, `createWindowManager`, `parseLayout` and `getWindow`, and every public type. Everything else in the core (the geometry helpers, the `DEFAULT_*` constants) is promised only on the `react-floating-windows/core` entry. `tests/ssr/exports.test.ts` checks the list of exports of both entries.
- Focus, announcements and everything that touches the DOM belong to the React layer. The core knows nothing about them: its `activeId` says which window is active, not which element has focus.
- The core's tests run in Node, without a browser (`pnpm test:core`). The React layer is tested in real browsers.
- The core has no knowledge of React lifecycles, so React code must tolerate being unmounted and mounted again (Strict Mode, `Activity`) by registering and unregistering with the store in effects.
- Size, minified and gzipped, React not included, measured with `pnpm size` on 2026-12-20: the React entry about 21 kB, which includes the core, and the core entry about 9.3 kB.

# 6. An unbundled build with a client boundary

Status: accepted, 2026-12-20

## Context

In a framework with Server Components (Next.js App Router), a file marked `"use client"` is a boundary: the server imports it as a reference to client code. The parts of this package use state, context and effects, so they run on the client, but a page should be able to write `<WindowManager.Root>` in a Server Component without a wrapper of its own, and `createWindowManager` and `parseLayout` must stay importable on the server.

## Decision

- The build is unbundled (`unbundle: true` in `tsdown.config.ts`): one output file per source file.
- Three output modules start with `"use client"`: `react/manager/parts.js`, `react/window/parts.js` and `react/hooks.js`. They are the modules that the namespaces `WindowManager` and `Window` and the hooks come from.
- `dist/index.js` carries no directive and only re-exports: the namespaces `WindowManager` and `Window`, the three hooks, and `createWindowManager`, `getWindow` and `parseLayout` from the core. `dist/core/index.js` has no directive and imports no React.
- `scripts/check-dist.mjs` (in `pnpm check` and CI) fails if the entry has a directive or code of its own, if a module the entry re-exports from does not start with the directive, if the entry exports anything beyond the names above, or if a file that a server can reach (the entry and the core, not going into the client modules) imports React or carries the directive. `scripts/check-pack.mjs` checks on the packed tarball that the entry has no directive and that some file has one. `pnpm check:next` installs the tarball into a Next.js app (`tests/next`), builds it, starts it and requests a route that uses the parts from a Server Component, one from a Client Component, and one with a layout computed on the server; CI runs it in its own job.

## Alternatives

| Option                                                | Why not                                                                                                                                                                                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One entry file that starts with `"use client"`        | `WindowManager` would be a single client reference, and a Server Component cannot read a member such as `WindowManager.Root` off one (recorded in `tsdown.config.ts`). Every use would need a client file of the user's own. |
| A bundled build with a banner that adds the directive | The bundler moves the namespaces into a shared chunk, so the entry never imports a file that could carry the directive (also recorded in `tsdown.config.ts`).                                                                |
| No directive anywhere                                 | The parts call `useState`, `useEffect` and `createContext`, which a Server Component cannot run, so every user would have to wrap them.                                                                                      |

## Consequences

- `dist/` holds many small files, and `sideEffects: false` lets bundlers drop what is unused. `pnpm size` measures the entries as an application would bundle them.
- `src/index.ts` must not carry `"use client"` and must only re-export. Adding a new module for the parts or the hooks means adding it to the list of client modules in `tsdown.config.ts`.
- The core stays free of the directive and of React, so it also works in a Server Component, a worker or Node.
- The server renders the parts without frames (see [ARCHITECTURE.md](../ARCHITECTURE.md), "Server rendering"), so hydration has nothing to correct.

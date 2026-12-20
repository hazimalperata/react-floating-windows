# 3. ESM only

Status: accepted, 2026-12-20

## Context

Version 0.x was built for both module systems: its `package.json` had `main` pointing at `dist/index.cjs`, `module`, and an `exports` map with `import` and `require` conditions. The package now has two entries, the React layer and a core that other code may import on its own, and its build and publishing tools have their own requirements.

## Decision

`package.json` says:

- `"type": "module"` and `"sideEffects": false`.
- An `exports` map with `"."` (the React entry) and `"./core"` (the core), each with a `types` and a `default` condition that point into `dist/`, and `"./package.json"`. There is no `main`, `module` or `require` condition and no CommonJS file in the package.
- `engines.node` is `>=22.18`.
- React and React DOM are optional peer dependencies at `^18.0.0 || ^19.0.0`.

For a consumer this means: the package is loaded with `import`. npm prints a warning when the package is installed under an older Node (an error if `engine-strict` is set). `pnpm check:package` runs `publint` and `attw --profile esm-only` on the packed tarball, and CI runs the checks on Node 22 and 24.

## Alternatives

| Option                | Why not                                                                                                                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dual ESM and CommonJS | Two builds of every file, and a consumer can load both and end up with two copies of the module, each with its own state. Node loads a plain ES module with `require()` from 20.19 and 22.12 on, so CommonJS consumers on those versions are not shut out. |
| CommonJS only         | Bundlers tree-shake ES modules better, browsers read them natively, and the core entry is meant to be imported directly.                                                                                                                                   |

## Consequences

- `engines.node` is `>=22.18`, and npm warns below it. A project whose Node cannot `require()` an ES module (before 20.19 and 22.12, the versions named in the table above) cannot load the package with `require`, and has to use `import`.
- There is one build output. `attw` with the `esm-only` profile checks that both entries and their types resolve.
- The migration guide tells 0.x users about the change (`docs/MIGRATION.md`).

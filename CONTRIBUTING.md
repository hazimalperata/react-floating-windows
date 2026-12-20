# Contributing

Thanks for helping. Small fixes can go straight to a pull request. For a new feature, or a change in how windows behave, please open an issue first so we can agree on it before you spend time.

## Set up

You need Node 22.18 or newer and [pnpm](https://pnpm.io/) (the version is in the `packageManager` field of `package.json`).

```sh
git clone https://github.com/hazimalperata/react-floating-windows
cd react-floating-windows
pnpm install
pnpm exec playwright install
pnpm dev
```

`pnpm dev` serves the playground in `dev/`, which imports the library from `src/`. `pnpm exec playwright install` downloads the browsers (Chromium, Firefox and WebKit) that the interaction tests run in. You need it once.

## Before you open a pull request

```sh
pnpm check
```

`pnpm check` runs everything CI runs on the package: lint, format check, type check (the library and the examples), the core, server-rendering and release-script tests, the build, the checks of `dist` and of the packed tarball, the README check, the size check, and the browser tests. While you work, parts of it are available on their own:

- `pnpm test:core`, `pnpm test:ssr` and `pnpm test:scripts` (the release script) run in Node, without a browser.
- `pnpm test:browser` runs the tests in all three browsers. `BROWSERS=chromium pnpm test:browser` limits it to one; add a file name to run one file.
- `pnpm lint`, `pnpm format` (writes) and `pnpm typecheck`.

`pnpm check` leaves out `pnpm check:next`. That one builds the package, installs it into a small Next.js app (`tests/next`) and checks that the parts work from a Server Component. It needs the network and takes minutes, and CI runs it as its own job. Run it if you touch the build, the entry files or anything about server rendering.

Also:

- Add a test for new behavior. Geometry and store behavior are tested in Node (`tests/core`); anything with pointers, focus or the DOM is tested in a browser (`tests/react`).
- If you change pointer or keyboard behavior, try it by hand in `pnpm dev`.
- Code in the README is copied from files in `examples/`, and `pnpm check:readme` fails if they differ. Change the example, then the README.
- If users will notice the change, add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
- Do not add a runtime dependency.

## The documentation site

The site is in `site/`. It is its own package with its own lockfile, and the root's lint, format and type checks ignore it. The documentation pages are generated from the README and `docs/MIGRATION.md`, so change the text there; the live examples are the files in `examples/`. Both are read from the repository root, so the library, the README and the examples you see on the site are the ones in your checkout.

```sh
pnpm build                 # at the root, once: the checks compare the site's sizes with dist/
cd site
pnpm install
pnpm exec playwright install chromium
pnpm dev                   # http://localhost:4340/react-floating-windows/
pnpm check                 # everything CI runs for the site
```

`pnpm check` in `site/` generates the pages, checks formatting and types, runs the unit tests, compares the sizes the site and the README state with `pnpm size`, builds the site, checks every link and anchor in the build, and runs the browser tests (Chromium) including an accessibility scan. `pnpm format` in `site/` writes the formatting.

## What to know about the code

[AGENTS.md](AGENTS.md) lists the rules that are easy to break, and they apply to people too. The most important ones: the core has no React and no DOM, and React never renders during a drag. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the two layers fit together, and [docs/adr](docs/adr) holds the reasons behind the larger decisions.

Some things are out of scope on purpose: docking, tabs and tiling panes; modal dialogs, focus traps and backdrops; a theme or a stylesheet; adapters for other frameworks; and windows whose position and size are controlled from React on every frame.

## Releasing (maintainers)

A release is a tag on `main` that starts the release workflow: one job builds and checks the package, a second one publishes the tarball that the first one made. The steps, the one-time setup on GitHub and npm, and what to do when a release fails are in [docs/RELEASING.md](docs/RELEASING.md).

## Conduct

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

# 7. The site is a separate Astro package, and its documentation is generated from the README

Status: accepted, 2026-12-20

## Context

The package needs a public site: a landing page that lets a developer try the windows, documentation for every part, and the repository's examples running live. It is hosted on GitHub Pages under `https://hazimalperata.github.io/react-floating-windows/`, so everything has to work below a base path, with no server.

Two things go wrong with a site like this. Text and code are copied from the repository and drift from it. And the site's tooling leaks into the library: a dependency, a lint rule or a config that the package never needed. The library has no runtime dependency and a strict boundary around its packed files ([ADR 0006](0006-unbundled-build-with-a-client-boundary.md)).

## Decision

- **The site is its own package in `site/`**, with its own `package.json` and lockfile. It is not a workspace member. The root's ESLint, Prettier and type-check programs ignore it, and `pnpm check:package` fails if anything from `site/` reaches the tarball.
- **It is built with Astro 7**, static output, with React islands for what is interactive (the landing page and the live examples) and MDX for pages. `site` and `base` are set once in `site/astro.config.mjs`; every other address is built from them.
- **The documentation pages are generated and never edited.** `site/scripts/generate-docs.mjs` reads `README.md` and `docs/MIGRATION.md`, cuts them at their second-level headings according to the page map in `site/docs.map.mjs`, and writes the pages into the content folder, where they are not committed. A section that is in no page and not on the map's list of left-out sections fails the build, and so does a link the generator cannot place. Text is changed in the README, not on the site ([AGENTS.md](../../AGENTS.md), rule 13).
- **Examples run from the files in `examples/`.** The site imports them as components to run and as raw text to show, so the code on a page is the code that runs, and the same files are type-checked and tested by the package.
- **The site runs the library from `../src`**, through an alias for both entries, with React deduplicated so a page has one React. No tarball and no copy of the library is committed.
- **Numbers on pages come from `site/src/landing/facts.ts`.** `pnpm check` in `site/` compares its two sizes, and the sentence in the README that states them, with the output of `pnpm size`, and fails on a difference.
- **One command checks the site** (`pnpm check` in `site/`): generate, format, types, unit tests, the facts check, build, a check that every internal link and anchor in the build resolves, and browser tests in Chromium that include an accessibility scan. CI runs it on every pull request as the `site` job. A push to `main` publishes the build to GitHub Pages through `.github/workflows/pages.yml`: a `build` job with read permission, and a `deploy` job that installs nothing and holds the only write permission.

## Alternatives

Weighed on 2026-12-20, against the stack's own documentation and the state of its releases at that date.

| Option                                                      | Why not                                                                                                                                                                                                                                |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plain Vite with prerendering written by hand                | No new tool, but this project would own the route list, the head tags of every page, the site map, the Markdown pipeline, the 404 page and the prerender script, and one person has to keep them working.                              |
| A documentation framework (Starlight, Docusaurus and alike) | Quickest to a working documentation site, but each brings its own page chrome and layout. The look of this site would be mostly overrides, and several of them replace the build tool as well.                                         |
| Documentation pages written by hand                         | Text and code would be a second copy of the README and the examples. They would drift, and nothing would say so. Generating them makes the README the one source and turns a forgotten section into a failed build.                    |
| A workspace member of the root                              | The site's dependencies (a site generator, a search indexer, a highlighter) would sit in the root's lockfile and in every contributor's install, and the root's checks would have to be told, package by package, to leave them alone. |

## Consequences

- Contributors change documentation in the README and see it on the site after the next build. Editing a generated page does nothing, because the next build overwrites it.
- The site has its own lockfile and its own Dependabot entry, and CI installs the root first (the facts check measures `dist/`) and then the site.
- Every push to `main` publishes the site, and GitHub Pages must have "GitHub Actions" as its source. The deploy job runs only for `main`; pull requests only check.
- A change to the library that changes a size, a part name or an example shows up as a failing site check until the README and `facts.ts` follow.
- At ten times the pages, the generator and the page map grow linearly, search is an index built at build time, and the files are static, so traffic is not a concern. Versioned documentation would be one folder of pages per version. A documentation theme can be added to the same Astro project without moving the landing page.
- Leaving Astro would cost the layouts, the page templates and the build configuration. The React components of the landing page and the examples, the generator's output in Markdown, the README and the examples stay as they are.

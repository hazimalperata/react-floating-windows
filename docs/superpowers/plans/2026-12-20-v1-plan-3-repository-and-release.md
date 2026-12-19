# v1, plan 3 of 3: repository files, the new name, releases

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything around the code that makes this a project someone can trust and contribute to: license, community files, architecture notes and decision records, a migration guide, a correct README with tested examples, the new package name, and a release workflow that publishes from a tag.

**Architecture:** Plain Markdown and YAML modelled on the maintainer's other project, `lonesome` (a local checkout is at `C:\Users\hazim\Apps\lonesome`; read its files for tone and structure, do not copy its content). Three small Node scripts guard the things prose cannot: what goes into the tarball, that the README's code is the tested code, and that a tag, the version and the changelog agree.

**Tech Stack:** Markdown, GitHub issue forms, GitHub Actions, npm Trusted Publishing (OIDC), Node scripts with no dependencies, Vitest for the scripts.

**Spec:** `docs/superpowers/specs/2026-12-19-v1-redesign-design.md` (sections Repository, CI, Releases, Open decisions).

**Builds on:** plans 1 and 2. Tasks 2 to 5 need the React layer to exist.

## Global Constraints

- The package is named `react-floating-windows`. The repository will be `https://github.com/hazimalperata/react-floating-windows`. Use these everywhere; the old name `react-window-modals` appears only in the migration guide, the changelog and `docs/RELEASING.md`.
- English everywhere. Plain words, short sentences, the tone of `lonesome`'s documents. No marketing language, no emoji, no badges that need a service with an account.
- Documents for users and contributors do not describe how the project is run internally: no mention of planning documents, review processes or tools used to write the code. `AGENTS.md` is the one file addressed to coding agents.
- Nothing is pushed, tagged or published by an implementer. No `gh` command that writes. No `npm publish`, not even with `--dry-run` against the registry; `pnpm pack` is the local check.
- Free tools only. Actions pinned by full commit SHA with the version in a trailing comment.
- Zero runtime dependencies. Scripts under `scripts/` use Node's standard library only.
- TypeScript stays on `~6.0`. Node `>=22.18`.
- Before writing a workflow step or an npm option, read the current official documentation for it (npm Trusted Publishing, `npm publish` flags, GitHub issue forms, Dependabot options). These changed during 2025 and 2026. Where reality differs from this plan, follow reality and report the difference.
- Implementers do not commit. The controller commits after review.
- Windows with Git Bash: write files with the file-writing tool, read a command's own exit code.

## Review Focus

1. A pre-release tag (`v1.0.0-rc.1`) published under `latest`, or a stable tag published under `next`: the dist-tag comes from the version, and nothing else. (Task 5)
2. A tag that disagrees with `package.json`'s version, or a version with no section in the changelog: the release stops before anything is published. (Task 5)
3. The tarball carrying files it should not (`src`, `tests`, `.superpowers`, planning documents, source maps), or missing `dist/core`: the pack check fails. (Task 2)
4. An example file changed without the README, or a code block in the README that no file backs: the README check fails. (Task 4)
5. The changelog section of the last version in the file, of a version whose text contains regular-expression characters (`1.0.0-rc.1`), and of a version followed directly by the link definitions: each is extracted whole and without the next section. (Task 5)

---

### Task 1: License, community files, GitHub templates

No dependency on plan 2. Touches no file that another task touches.

**Files:** create `LICENSE`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/ISSUE_TEMPLATE/feature_request.yml`, `.github/ISSUE_TEMPLATE/config.yml`, `.github/pull_request_template.md`, `.github/dependabot.yml`.

- [ ] **Step 1: `LICENSE`.** MIT, the same text as `lonesome`'s. The copyright line carries the year of this repository's first commit through 2026 (`git log --reverse --format=%ad --date=format:%Y` gives the first year) and the same holder name as `lonesome`'s.
- [ ] **Step 2: `CODE_OF_CONDUCT.md`.** The same code and the same way of reporting as `lonesome`'s file, with this project's name and URL.
- [ ] **Step 3: `SECURITY.md`.** Sections as in `lonesome`: supported versions (the latest 1.x release), reporting through GitHub's private security advisories for this repository, the same honest line about response time, and "What the library touches": it runs in the page and makes no network requests; it reads and writes `localStorage`, or the storage object it is given, only when the `persist` option is set, and only under the given key; it attaches listeners to the document during a drag and removes them afterwards; it has no runtime dependencies; releases are published from GitHub Actions with provenance.
- [ ] **Step 4: Issue forms.** `bug_report.yml`: version of the package, React version, browser and operating system, input type (mouse, touch, pen, keyboard), what happened, what was expected, a minimal reproduction (link or code), with the required fields marked. `feature_request.yml`: the problem, the proposed change, alternatives. `config.yml`: blank issues off, a contact link to the security advisory page. Check every key against GitHub's current issue-form schema.
- [ ] **Step 5: `pull_request_template.md`.** "What and why", then a checklist: `pnpm check` passes; new behaviour has a test; a change to pointer or keyboard behaviour was tried by hand in `pnpm dev`; a change users will notice has a line under **Unreleased** in `CHANGELOG.md`; no new runtime dependency.
- [ ] **Step 6: `dependabot.yml`.** Two ecosystems, `github-actions` and `npm`, monthly, each grouped into one pull request. For npm: ignore major and minor updates of `typescript`, and major updates of `react`, `react-dom`, `@types/react`, `@types/react-dom`.
- [ ] **Step 7: Verify.** `pnpm exec prettier --check` on the eight files exits 0 (Prettier parses the YAML, so a syntax error fails here). Report anything that differed from GitHub's current documentation.

---

### Task 2: The new name, package metadata, changelog, pack check

**Files:** modify `package.json`, `.prettierignore`; create `CHANGELOG.md`, `scripts/check-pack.mjs`; modify any file under `src`, `tests`, `dev` that mentions the old name.

**Produces:** `pnpm check:package` runs `publint`, `attw` and `node scripts/check-pack.mjs`.

- [ ] **Step 1: `package.json`.** `name: "react-floating-windows"`; `description`: one sentence saying what it is (movable, resizable, keyboard-accessible floating windows for React, unstyled, with a window manager); `keywords` that a developer would search for (around ten, no stuffing); `license: "MIT"`; `repository: { type: "git", url: "git+https://github.com/hazimalperata/react-floating-windows.git" }`; `bugs` and `homepage` pointing at the same repository; `sideEffects: false`; `files: ["dist", "CHANGELOG.md"]`; `engines.node` unchanged. Leave `version` as it is: the version is set when a release is cut. Keep the existing `author` if there is one.
- [ ] **Step 2: Old name.** `git grep -n "react-window-modals"` afterwards may only match `docs/superpowers/**`, `README.md` (rewritten in Task 4) and the lockfile's absence of it (run `pnpm install` so the lockfile's importer name, if any, follows).
- [ ] **Step 3: `CHANGELOG.md`.** Keep a Changelog 1.1.0 and Semantic Versioning, the same header sentence form as `lonesome`'s. One section, `## [Unreleased]`, describing 1.0.0 for a user of the library: **Added** (what the library now does, one line per capability, in the words a consumer would use), **Changed** (the package name; ESM only; Node and React ranges; the API is new, with a pointer to `docs/MIGRATION.md`), **Removed** (the 0.x hooks and components, by name). Below it, one line stating that 0.x versions were published as `react-window-modals`. Link definitions at the bottom use the new repository.
- [ ] **Step 4: `scripts/check-pack.mjs`.** Runs `pnpm pack` into a fresh temporary directory, reads the tarball's file list, and exits non-zero with a clear message unless: every path is `package.json`, `README.md`, `LICENSE`, `CHANGELOG.md` or under `dist/`; `dist/index.js`, `dist/index.d.ts`, `dist/core/index.js`, `dist/core/index.d.ts` are present; no path ends in `.map`; the tarball's `package.json` has no `devDependencies`-only fields leaking into `dependencies` (that is: `dependencies` is absent or empty). It then imports `dist/core/index.js` from the unpacked tarball in a child Node process and checks it exports `createWindowManager` and `parseLayout`. The temporary directory is removed at the end, also on failure. (Review Focus 3)
- [ ] **Step 5: Prove the check.** Temporarily add `"src"` to `files`, run the script, see it fail naming `src/`; undo. Put the output in the report.
- [ ] **Step 6:** `pnpm check` passes.

---

### Task 3: Architecture note, decision records, migration guide, contributor guides

**Files:** create `docs/ARCHITECTURE.md`, `docs/adr/0001-core-and-react-split.md`, `docs/adr/0002-direct-dom-writes-during-gestures.md`, `docs/adr/0003-esm-only.md`, `docs/adr/0004-one-portaled-surface.md`, `docs/adr/0005-releases-from-a-tag.md`, `docs/MIGRATION.md`, `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`; modify `.prettierignore` if needed.

Read first: `src/core/index.ts`, `src/index.ts`, the files under `src/react`, and the spec's Architecture section. Every statement in these documents must be true of the code as it is; where the spec and the code differ, the code wins and the difference goes in your report.

- [ ] **Step 1: `docs/ARCHITECTURE.md`** (about 80 to 120 lines). A text diagram of the two layers and the data flow (pointer event, gesture, store live rectangle, rectangle listener, CSS variables; and the separate path store snapshot, `useSyncExternalStore`, React render). Then short sections: the store and its two kinds of listeners; what a gesture does and why React does not render during one; the surface and coordinates (boundary or viewport, scale, clamping modes); order, focus and stages; layout and persistence; server rendering; where the accessibility behaviour lives.
- [ ] **Step 2: Decision records.** Each in `lonesome`'s form: title, `Status: accepted, 2026-12-20`, Context, Decision, Alternatives (a table: option, why not), Consequences. Content comes from the spec's Approaches, Architecture and Tooling sections:
  - 0001: a framework-free core and a thin React layer. Alternatives: hooks only (the 0.x shape), one styled component, a state-machine library as a dependency.
  - 0002: gestures write CSS variables from a store listener and commit to React state once at the end. Alternatives: React state per pointer move, `top` and `left`, a transform written by React, an animation library.
  - 0003: ESM only, Node 22.18 or newer. Alternatives: dual ESM and CJS, CJS only.
  - 0004: every frame of one manager is portaled into one surface. Alternatives: render in place, a portal per window to `body`, several surfaces per manager.
  - 0005: a hand-written changelog and a tag start a release, published through npm Trusted Publishing. Alternatives: Changesets, semantic-release, a stored npm token.
- [ ] **Step 3: `docs/MIGRATION.md`.** For someone on 0.x. The old API is in the README as it was before this plan (`git show main:README.md`) and in the old source (`git show main:src/index.ts` and the files it exports). Sections: what changed and why in five lines; install (new name, uninstall the old one); a table from each 0.x export (`WindowManagerProvider`, `WindowProvider`, `WindowWrapper`, `useDraggableWindow`, `useResizableWindow`, `WindowDirections`, and any other the old entry exported) to what replaces it; one before-and-after example of a single draggable, resizable window; what has no equivalent (sizing a window to its content) and what to do instead; requirements (React 18 or 19, ESM, Node). The after-example must be one of the example files from Task 4 if Task 4 is done, otherwise code that you type-check by placing it temporarily in `tests/` (and removing it).
- [ ] **Step 4: `CONTRIBUTING.md`.** `lonesome`'s structure: when to open an issue first; set up (`pnpm install`, `pnpm exec playwright install`, `pnpm dev`); before a pull request (`pnpm check`, and which script runs only part of it); what to know about the code (points at `AGENTS.md` and `docs/ARCHITECTURE.md`); what is out of scope on purpose (the spec's Non-goals, in one or two sentences); conduct. The "Releasing (maintainers)" section is added by Task 5.
- [ ] **Step 5: `AGENTS.md` and `CLAUDE.md`.** `AGENTS.md` in `lonesome`'s form: one paragraph on what this is and what to read first; Commands; "Rules that are easy to break" (numbered, each with the reason): no React or DOM in `src/core`; no browser global during render; no React state update on a pointer move; every layout effect through `useIsomorphicLayoutEffect`; snapshots are immutable and an action that changes nothing must not notify; the library sets only the functional inline styles and no class names; no runtime dependency; a tag publishes, so never push one unless the maintainer asked; then "Where things are" (a table from what you want to change to the file), Testing (which project tests what, why browser tests and not jsdom, how to run one file), Conventions (English, comments say why, user-visible text comes from `labels`, a line under **Unreleased** for anything users notice). `CLAUDE.md` is one line: `@AGENTS.md`.
- [ ] **Step 6: Verify.** `pnpm exec prettier --check` on the new files; every relative link in them resolves to an existing file (write a five-line Node check in the scratch directory, not in the repository, and put its output in the report); every command named in them exists in `package.json`'s scripts.

---

### Task 4: README and tested examples

The README written here is complete and correct but plain: no banner, no recording. Those come later with the demo site and replace the top of this file, not its content.

**Files:** create `examples/basic.tsx`, `examples/styled.tsx` with `examples/styled.css`, `examples/taskbar.tsx`, `examples/controlled-layout.tsx`, `examples/persist.tsx`, `examples/keyboard-menu.tsx`, `tests/react/examples.test.tsx`, `tests/ssr/examples.test.tsx`, `scripts/check-readme.mjs`; rewrite `README.md`; modify `tsconfig.json` (include `examples`), `eslint.config.js`, `.prettierignore` (remove `README.md`), `package.json` (`check:readme`, added to `check`).

- [ ] **Step 1: Examples.** Each file default-exports one component and imports from `react-floating-windows` (map that name to `src/index.ts` with a `paths` entry and a Vitest alias, so the examples read exactly as a consumer's code). Each is short enough to read in the README (under 60 lines):
  - `basic`: a boundary with one window: title bar, title, close button, the eight resize handles, a trigger.
  - `styled`: the same window with the CSS that makes it look like a window, using only the data attributes (`data-active`, `data-dragging`, `data-stage`) and the CSS variables.
  - `taskbar`: three windows and a taskbar built from `useWindows()`, with minimize and maximize buttons.
  - `controlled-layout`: `layout` and `onLayoutChange` with a "reset layout" button.
  - `persist`: `persist={{ key }}`.
  - `keyboard-menu`: a menu built from `useWindow()` that moves, resizes, maximizes and snaps the window without dragging.
- [ ] **Step 2: Tests.** `tests/react/examples.test.tsx`: each example renders, its window is visible, `axe-core` reports no violations, and one interaction per example works (drag the basic window by its title bar; the taskbar button restores a minimized window; the reset button moves the window back; the saved position survives a remount; a menu item maximizes). `tests/ssr/examples.test.tsx`: `renderToString` of each example does not throw and logs nothing on `console.error`.
- [ ] **Step 3: `scripts/check-readme.mjs`.** In `README.md` and `docs/MIGRATION.md`, a fenced `tsx` or `css` block directly preceded by the line `<!-- example: <path> -->` must be byte-equal to that file (line endings normalized, one trailing newline ignored). A `tsx` block without such a line fails, with the line number. Exits non-zero with a message that names the block and the file. Prove it: change one character in an example, run it, see it fail, undo; put the output in the report. (Review Focus 4)
- [ ] **Step 4: `README.md`.** Read `lonesome`'s README for the voice. Sections, in this order: the name and one sentence on what it is; what it does (six to eight short points, each a capability a developer cares about, not an adjective); Install; Quick start (the `basic` example, then two lines on styling pointing at `styled`); Parts (a table: part, what it renders, its main props); Hooks; Styling (data attributes and CSS variables, with the `styled` CSS); Keyboard and accessibility (a table of keys; what the library does for screen readers and what the consumer must still provide, such as a title); Snapping; Saving the layout (`persist`, then controlled); Server rendering and Next.js (where the `"use client"` boundary is, that windows render after hydration); Using the core without React (five lines and a link to the architecture note); Requirements (React 18 or 19, ESM, Node, browsers tested); Migrating from `react-window-modals`; Contributing; License. No claim that is not covered by a test. No comparison with other libraries by name.
- [ ] **Step 5:** `pnpm check` passes, including `check:readme`.

---

### Task 5: Release workflow

**Files:** create `scripts/release-notes.mjs`, `tests/scripts/release-notes.test.ts`, `.github/workflows/release.yml`, `docs/RELEASING.md`; modify `vitest.config.ts` (a Node project `scripts` for `tests/scripts`), `package.json` (`test:scripts`, added to `check`), `CONTRIBUTING.md` (the "Releasing (maintainers)" section, pointing at `docs/RELEASING.md`).

**Produces:**

```ts
// scripts/release-notes.mjs — also runnable: node scripts/release-notes.mjs <tag> <notes file>
export function sectionFor(changelog: string, version: string): string;   // "" when there is none
export function distTagFor(version: string): "latest" | "next";
export function checkRelease(input: { tag: string; packageVersion: string; changelog: string }):
  { ok: true; version: string; distTag: "latest" | "next"; notes: string } | { ok: false; error: string };
```

Run as a command it writes the notes to the given file, prints `dist-tag=<value>` and `prerelease=<true|false>` lines to the file named by `GITHUB_OUTPUT` when that variable is set, and exits 1 with the error on stderr when the check fails.

- [ ] **Step 1: `release-notes.test.ts`.**
  - `distTagFor("1.0.0")` is `"latest"`; `"1.0.0-rc.1"`, `"1.1.0-beta.2"` and `"2.0.0-next.0"` are `"next"`. (Review Focus 1)
  - `sectionFor` returns the body of `## [1.0.0] - 2027-01-10` without the heading and without the next section; of the last version in the file, stopping before the link definitions; of `1.0.0-rc.1` when a section `1.0.0-rc.10` and a section `1x0.0-rc.1` also exist (the dots are literal and the match is on the whole version); and `""` for a version that has no section. (Review Focus 5)
  - `checkRelease` fails with a message that names both values when the tag is `v1.0.1` and the package version is `1.0.0`; fails when the tag does not start with `v`; fails when the changelog has no section for the version, and when that section is empty; succeeds with the notes, the version and the dist-tag otherwise. (Review Focus 2)
  - Run as a command against temporary files: writes the notes file, appends the two output lines to a temporary `GITHUB_OUTPUT` file, exit code 0; and exit code 1 with nothing written when the versions disagree.
- [ ] **Step 2: Implement `scripts/release-notes.mjs`.** Standard library only. When run as a command it reads `package.json` and `CHANGELOG.md` from the repository root.
- [ ] **Step 3: `.github/workflows/release.yml`.** Triggers: a pushed tag `v*`, and `workflow_dispatch` (which builds, checks and uploads the tarball as an artifact, and publishes nothing). Top-level `permissions: contents: read`. One job with `contents: write` and `id-token: write`:
  1. Check out, set up pnpm and Node 24 with the npm registry URL, install with `--frozen-lockfile`, install the Playwright browsers with their system dependencies.
  2. On a tag: `node scripts/release-notes.mjs "$GITHUB_REF_NAME" notes.md` (as a step with an `id`, so later steps read its outputs). This runs before the long checks, so a wrong version fails in seconds.
  3. `pnpm check`.
  4. `pnpm pack`, upload the tarball as an artifact.
  5. On a tag: publish the packed tarball to npm with the dist-tag from step 2, through Trusted Publishing: no token, provenance attached. Read npm's current Trusted Publishing documentation for the exact requirements (minimum npm CLI version, whether `--provenance` is implied, how a tarball path is passed) and make the workflow meet them explicitly, for example by updating npm in the job if the runner's version is too old.
  6. On a tag: `gh release create` with the tag, the title `v<version>`, `--notes-file notes.md`, `--verify-tag`, the tarball attached, and `--prerelease` when step 2 said so.
  Every action pinned by full commit SHA. A tag pushed from a fork or a branch other than `main` is not special-cased; say in `docs/RELEASING.md` that the tag must point at a commit on `main`.
- [ ] **Step 4: `docs/RELEASING.md`.** For the maintainer. Two parts.
  **One-time setup, in this order:** (1) rename the GitHub repository to `react-floating-windows`, update its description and topics, and update the local remote; (2) publish the first version of the new package by hand from a clean checkout (`pnpm install`, `pnpm check`, `npm login`, `npm publish --tag next` for a release candidate), because a package must exist before a trusted publisher can be attached to it — check npm's documentation for whether this is still required, and say so if it is not; (3) on npmjs.com, add the trusted publisher: this repository, the workflow file `release.yml`; (4) after 1.0.0 is out, deprecate every version of `react-window-modals` with a message that names the new package and links the migration guide (give the exact `npm deprecate` command); (5) update the project page on the maintainer's website: title, npm link, description, the import in its code sample, and a redirect if the page's address changes; (6) turn on private vulnerability reporting in the repository's settings, which `SECURITY.md` relies on.
  **Each release:** set `version` in `package.json`; in `CHANGELOG.md` rename **Unreleased** to the version with the date, add a new empty **Unreleased**, update the link definitions; commit; `git tag vX.Y.Z`; `git push origin main vX.Y.Z`; watch the workflow; check the package page and the release page. Release candidates use `1.0.0-rc.N` and land on the `next` dist-tag. What to do if publishing fails half way (npm published, GitHub release missing: create the release by hand from the same notes; never reuse a version number).
- [ ] **Step 5: Verify.** `pnpm check` passes with the new test project. `pnpm exec prettier --check .github/workflows/release.yml` passes. State plainly in the report that the workflow itself cannot be run before the repository is on GitHub with the new name, and list what the first manual run (`workflow_dispatch`) should be watched for.

---

## Self-review

- Spec coverage: LICENSE, changelog, contributing, security, code of conduct (T1, T2, T3); `AGENTS.md` and `CLAUDE.md` (T3); architecture note and decision records for the four decisions the spec names, plus the release flow (T3); migration guide (T3); issue and pull request templates, Dependabot with TypeScript held (T1); the rename in the package, the docs and the examples (T2, T4), and the parts of it that only the maintainer can do, written down in order (T5); release from a tag with Trusted Publishing, notes from the changelog, pre-releases on `next` (T5); examples that are real, type-checked, rendered files (T4).
- Already done in plan 1: `.editorconfig`, `.gitattributes`, `.gitignore`, the removal of `agent.md`, CI.
- Not in this plan, by design: the demo and docs site, `llms.txt`, the banner and the demo recording, the first release itself.
- The README here has no images. That is deliberate: the recording is made from the demo site, which has its own design.

# 5. A hand-written changelog and a tag start a release

Status: accepted, 2026-12-20

## Context

The package has one maintainer and one published package. A release has to be something the maintainer can do in a few minutes and cannot do by accident, and it must not depend on a long-lived secret stored in the repository.

## Decision

- `CHANGELOG.md` is written by hand, in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) form. Changes that users will notice go under **Unreleased** as they are made.
- To release, the maintainer sets the version in `package.json`, renames **Unreleased** in the changelog to the version with its date and adds a new empty **Unreleased**, commits, and pushes a tag `vX.Y.Z`.
- A pushed tag starts the release workflow, which has two jobs. `build` runs the checks and packs the tarball. `publish` takes that tarball, checks that it is the same file, publishes it to npm through npm Trusted Publishing (the job signs in with an OpenID Connect token, so no npm token is stored in the repository, and the package carries provenance), and creates the GitHub release with the notes from the changelog.
- A pre-release (`1.0.0-rc.1`) is published with `--tag next`, not `latest`.
- At the time of writing, npm cannot attach a trusted publisher to a package that does not exist yet, so the first version under the new name is published by hand, as a release candidate. It has no provenance. npm's documentation does not say what tags the first version of a new package gets, so that version may also be tagged `latest` until 1.0.0 replaces it. Every version from 1.0.0 on is published from GitHub Actions with provenance. The first release through the workflow is a second release candidate, as a rehearsal, before 1.0.0.
- After 1.0.0 is published, every version of the old package, `react-window-modals`, is deprecated on npm with a message that names `react-floating-windows` and links the migration guide.
- The steps are in [docs/RELEASING.md](../RELEASING.md), and the workflow is [`.github/workflows/release.yml`](../../.github/workflows/release.yml). A manual run of the workflow is a dry run and publishes nothing.

## Alternatives

| Option             | Why not                                                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Changesets         | A bot, a version pull request and changelog text generated from change files. For one package and one maintainer, a hand-written changelog and a tag do the same job with less to maintain.                                 |
| semantic-release   | Derives the version and the notes from commit messages, so every commit message becomes release input. The project would have to write its commits for the tool, and the changelog for users would be a by-product of them. |
| A stored npm token | A secret that can publish, kept in the repository's settings. It can leak and it expires. Trusted Publishing gives the one workflow a short-lived credential for each run.                                                  |

## Consequences

- Pushing a tag is publishing. Nobody pushes a `v*` tag unless a release is meant (`AGENTS.md` says so).
- The changelog is the source of the release notes, so a missing line under **Unreleased** is a missing line in the release.
- `CHANGELOG.md` ships in the npm tarball and `docs/` does not, so the changelog links to documents on GitHub with full URLs.
- Trusted Publishing has to be set up once for the package on npmjs.com, naming this repository and the release workflow.
- The checks install dependencies from the registry (the Next.js check installs a fresh tree with no lockfile), and install scripts of packages run code. A job that can ask for the sign-in token of npm must not run that code, so the checks are in the `build` job, which cannot publish, and the `publish` job installs nothing from the registry: it downloads the tarball, compares its SHA-256 with the one `build` reported, and publishes it.
- Nothing but a pushed tag reaches `publish`; a manual run stops after `build`.

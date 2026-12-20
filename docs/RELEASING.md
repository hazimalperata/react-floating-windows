# Releasing

How a version of react-floating-windows gets to npm. The first part is done once, in order. The second part is done for every release.

A version number that has been published to npm can never be used again, even if you remove the package. Check each step before you go on to the next.

## One-time setup

Some of these steps are settings that only the owner of the repository and of the npm package can change: the repository name, private vulnerability reporting, the trusted publisher on npmjs.com, and the deprecation of the old package.

### 1. Rename the repository and turn on private vulnerability reporting

Do this before the branch with these files is merged into `main`. `SECURITY.md`, the issue chooser, the code of conduct and `CONTRIBUTING.md` link to `hazimalperata/react-floating-windows`, and those links work only after the rename. Trusted Publishing also compares the repository named in the run's identity token with the one you enter on npmjs.com, and npm checks `repository.url` in `package.json` against the provenance. Both must say `hazimalperata/react-floating-windows`, so the rename comes before the first publish from the workflow.

1. On GitHub, open the repository, then Settings, General, and change the repository name to `react-floating-windows`.
2. In the same place, update the description and the topics.
3. Point your local clone at the new name:

   ```sh
   git remote set-url origin https://github.com/hazimalperata/react-floating-windows.git
   git remote -v
   ```

4. Open Settings, then Code security, and turn on Private vulnerability reporting. `SECURITY.md` tells people to report problems there.

GitHub redirects the old address, so old links keep working.

### 2. Publish the first version by hand

A trusted publisher is configured on the settings page of a package on npmjs.com, and at the time of writing that means the package has to exist already: npm's documentation for the `npm trust` command says "The package you're configuring must already exist on the npm registry", and the documentation of Trusted Publishing tells you to start from your package settings. So the first version of `react-floating-windows` is published from your own machine, as a release candidate. If npm has since added a way to configure a trusted publisher before the first publish (look at the current documentation of `npm trust` and of Trusted Publishing), you can skip this step: do step 4 first, and release `1.0.0-rc.1` through the workflow in place of the rehearsal in step 5.

This step and the ones after it are done on `main`, so merge the branch first.

1. Set `version` in `package.json` to `1.0.0-rc.1`. In `CHANGELOG.md`, rename **Unreleased** to `[1.0.0-rc.1] - <date>` and add a new empty **Unreleased** above it. Commit this on `main`.
2. From a clean checkout of `main`, build, check and pack, then publish the packed file. Publishing the file from `pnpm pack` gives the same contents the workflow publishes; a bare `npm publish` would publish whatever happens to be in `dist/`.

   ```sh
   git status
   pnpm install --frozen-lockfile
   pnpm exec playwright install --with-deps
   pnpm check
   pnpm check:next
   pnpm build
   mkdir -p pack
   pnpm pack --pack-destination pack
   npm login
   npm publish ./pack/react-floating-windows-1.0.0-rc.1.tgz --tag next
   ```

   `git status` must show nothing to commit. `npm publish` asks you to confirm in the browser (or for a one-time code from your authenticator), so run it in a terminal you type in yourself: a shell that cannot wait for you stops with `EOTP` and publishes nothing. A login made with `npm login` lasts two hours. The `pack/` folder is ignored by git. Keep the leading `./` in the last command: without it npm reads `pack/...tgz` as a GitHub repository, not a file, and stops with a git error.

3. Do not push a tag for this version. The workflow would try to publish the same number again, and fail.

This first version has no provenance, because it was not built by the workflow. Every version from 1.0.0 on is published from GitHub Actions with provenance.

A new package is not visible at once. npm answers that the package is being processed, and for a few minutes the registry shows only a placeholder version, `0.0.0-stage`; then the real version replaces it as `latest` and `next`. Wait for that before you go on.

Check the result with `npm view react-floating-windows dist-tags`. It lists `next: 1.0.0-rc.1`. npm's documentation does not say what tags the first version of a new package gets, so it may list `latest: 1.0.0-rc.1` as well. If it does, that stays until `1.0.0` is published and moves `latest`; people who install `react-floating-windows` without a version get the release candidate until then. Do not try to remove `latest`: npm needs every package to have one.

### 3. Run the workflow once without publishing

Open the Actions tab on GitHub, choose Release, and run it from the `main` branch with Run workflow. A manual run does the `build` job only: it installs, runs `pnpm check` and `pnpm check:next` on GitHub's machines, packs the tarball and uploads it as an artifact. It never publishes and never creates a release. It shows, before any tag exists, whether the runner has what the checks need (the browsers, the network for the Next.js check) and whether the tarball is packed.

### 4. Add the trusted publisher on npmjs.com

Do this right before you push the tag of step 5, not earlier: a new trusted publisher that has not completed a publish within two days expires, and has to be deleted and created again.

1. On npmjs.com, open the package `react-floating-windows`, then Settings, then Trusted Publisher.
2. Choose GitHub Actions and fill in the fields exactly as written (they are case-sensitive):
   - Organization or user: `hazimalperata`
   - Repository: `react-floating-windows`
   - Workflow filename: `release.yml` (the file name only, with the extension)
   - Environment name: leave empty
3. Under allowed actions, allow both **npm publish** and **npm dist-tag**. The workflow publishes with `npm publish --tag`. npm's documentation lists the two as separate permissions and says the dist-tag permission is needed for `npm dist-tag`; it does not say whether `--tag` on publish needs it too. Allowing both from the start means the rehearsal in step 5 tests the real configuration. (`npm stage publish` is always allowed, but it waits for your approval with a one-time code, so the workflow does not use it.)
4. Save. npm does not check the settings when you save them, so a mistake shows up only when the workflow publishes (usually as `ENEEDAUTH`).

No npm token is created and nothing is stored in the repository's secrets. If you made a token for step 2, revoke it on npmjs.com under Access Tokens.

### 5. Rehearse the release with a release candidate, then release 1.0.0

The first publish by the workflow is the first time the sign-in without a token, the provenance, the publish of a packed file and the GitHub release are all used for real, so it must not be `1.0.0`. Release `1.0.0-rc.2` first, following **Each release** below: set `version` to `1.0.0-rc.2`, add `## [1.0.0-rc.2] - <date>` to `CHANGELOG.md` with at least one line under it, commit, push, tag `v1.0.0-rc.2` and push the tag. It is published with `--tag next`.

Then check it:

```sh
npm view react-floating-windows dist-tags
```

`next` must be `1.0.0-rc.2`. `latest` is either absent or still `1.0.0-rc.1`, as step 2 explained. The package page on npmjs.com must show the provenance badge, and the GitHub release must exist, marked as a pre-release, with the tarball attached. Only when all of that is right, release `1.0.0` the same way.

What goes under `## [1.0.0]` in `CHANGELOG.md` is the full notes for the first stable version: the Added, Changed and Removed lists that are under `1.0.0-rc.1`, moved or repeated, plus anything since. That section becomes the text of the GitHub release for 1.0.0 and the changelog entry that most people read, so it must not be the one line of the rehearsal. The release-candidate sections can then be removed or kept short. If something fails, see **If a release fails**.

### 6. Deprecate the old package

Do this after `1.0.0` is out, not before. It tells everyone who still installs `react-window-modals` where to go. One command covers every version, the pre-releases included:

```sh
npm deprecate "react-window-modals@*" "Renamed to react-floating-windows, a new API. Migration guide: https://github.com/hazimalperata/react-floating-windows/blob/main/docs/MIGRATION.md"
```

Then check that no version was missed. List the versions, and look at one stable version and one pre-release:

```sh
npm view react-window-modals versions --json
npm view "react-window-modals@0.2.0" deprecated
npm view "react-window-modals@0.1.0-beta.1" deprecated
```

Each of the two prints the message. If one prints nothing, run `npm deprecate "react-window-modals@<version>" "<the same message>"` for that version, and check the others in the list the same way.

### 7. Update the project page on your website

Change these on the page of the project:

- the title (`react-floating-windows`)
- the link to the package on npm
- the description
- the import in the code sample (`import { ... } from "react-floating-windows"`)
- a redirect from the old address to the new one, if the address of the page changes

## Each release

The tag must point at a commit on `main`. The workflow does not check this, so check it yourself before you push the tag: after `git push origin main`, `git branch -r --contains v1.0.1` (once the tag exists) must list `origin/main`.

Wait for a release to finish before you push the next tag. GitHub keeps one running and one waiting run of this workflow, and a newer waiting run replaces an older waiting one, so two tags pushed close together can lose the first release.

1. In `package.json`, set `version` to the new version, for example `1.0.1`. A release candidate is `1.0.0-rc.2`: it is published to the `next` tag, and the GitHub release is marked as a pre-release.
2. In `CHANGELOG.md`, rename **Unreleased** to the version with the date (`## [1.0.1] - 2027-02-01`) and add a new empty `## [Unreleased]` above it. The text under the version is the text of the GitHub release, and it must not be empty. Then update the link definitions at the bottom of the file, with the tag you are about to push (`v1.0.1`):

   ```text
   [Unreleased]: https://github.com/hazimalperata/react-floating-windows/compare/v1.0.1...HEAD
   [1.0.1]: https://github.com/hazimalperata/react-floating-windows/releases/tag/v1.0.1
   ```

   Every version that has a tag gets a `releases/tag` line. A version that has no tag, such as `1.0.0-rc.1`, which was published by hand, gets no line, and its heading stays plain text: a link to a tag that does not exist is a 404. Until the first tag is pushed, `[Unreleased]` stays as it is now, a link to the commits on `main`.

3. Check, commit and push the commit to `main`:

   ```sh
   pnpm check
   git add package.json CHANGELOG.md
   git commit -m "Release 1.0.1"
   git push origin main
   ```

4. Tag that commit and push the tag:

   ```sh
   git tag v1.0.1
   git branch -r --contains v1.0.1
   git push origin v1.0.1
   ```

   The branch list must include `origin/main`. Pushing a tag that starts with `v` starts the release. The tag is `v` followed by the exact version in `package.json`.

5. On GitHub, open the Actions tab and watch the workflow named Release. It has two jobs. The first, Build and check, checks that the tag, `package.json` and `CHANGELOG.md` agree (this takes seconds, and nothing has been published if it fails), runs `pnpm check` and `pnpm check:next`, packs the tarball and uploads it. The second, Publish, installs nothing from the registry: it downloads that tarball, checks that it is byte for byte the file the first job made, publishes it to npm with provenance, and creates the GitHub release with the tarball attached.
6. Check the result:

   ```sh
   npm view react-floating-windows dist-tags
   npm view react-floating-windows@1.0.1 version
   ```

   Open the package page on npmjs.com (it shows a provenance badge) and the release page on GitHub.

To try the workflow without publishing, run it by hand as described in step 3 of the setup. A manual run does the Build and check job only, and never publishes or creates a release.

## If a release fails

- **The workflow stops before the step "Publish to npm"** (the versions disagree, a check fails, the tarball does not match): nothing has been published. Fix the cause. If the tag is wrong, delete it locally and on GitHub (`git tag -d v1.0.1`, then `git push origin :refs/tags/v1.0.1`), commit the fix on `main`, and tag again.
- **npm published the version, but the GitHub release is missing:** the version is on npm for good, so do not tag or publish it again. Create the release by hand, from a checkout of the tag, with the tarball that the workflow run uploaded (on the run's page it is the artifact named `tarball`; `gh run download <run-id> --name tarball` downloads it):

  ```sh
  git checkout v1.0.1
  node scripts/release-notes.mjs v1.0.1 notes.md
  gh release create v1.0.1 react-floating-windows-1.0.1.tgz --title v1.0.1 --notes-file notes.md --verify-tag
  git checkout main
  ```

  Add `--prerelease` for a release candidate. `notes.md` is ignored by git.

- **The publish step fails with `ENEEDAUTH`:** the trusted publisher does not match, and nothing was published. Check the owner, the repository and the file name `release.yml` on npmjs.com, that **npm publish** (and **npm dist-tag**) is allowed, and that the repository was renamed (step 1). Then run it again for the same tag: open the failed run on the Actions tab and choose Re-run failed jobs. No new tag and no new version are needed. If the two days of a new trusted publisher have passed, delete it on npmjs.com and add it again first.
- **A version that was published is wrong:** never reuse its number. Publish the next one, and if needed run `npm deprecate "react-floating-windows@1.0.1" "Broken, use 1.0.2"`.

# Releasing

How a version of react-floating-windows gets to npm. The first part is done once, in order. The second part is done for every release.

A version number that has been published to npm can never be used again, even if you remove the package. Check each step before you go on to the next.

## One-time setup

Some of these steps are settings that only the owner of the repository and of the npm package can change: the repository name, the trusted publisher on npmjs.com, private vulnerability reporting, and the deprecation of the old package.

### 1. Rename the repository

Trusted Publishing compares the repository named in the run's identity token with the one you enter on npmjs.com, and npm checks `repository.url` in `package.json` against the provenance. Both must say `hazimalperata/react-floating-windows`, so the rename comes before the first publish from the workflow.

1. On GitHub, open the repository, then Settings, General, and change the repository name to `react-floating-windows`.
2. In the same place, update the description and the topics.
3. Point your local clone at the new name:

   ```sh
   git remote set-url origin https://github.com/hazimalperata/react-floating-windows.git
   git remote -v
   ```

GitHub redirects the old address, so old links keep working.

### 2. Publish the first version by hand

A trusted publisher is configured on the settings page of a package on npmjs.com, and at the time of writing that means the package has to exist already: npm's documentation for the `npm trust` command says "The package you're configuring must already exist on the npm registry", and the documentation of Trusted Publishing tells you to start from your package settings. So the first version of `react-floating-windows` is published from your own machine, as a release candidate on the `next` tag. If npm has since added a way to configure a trusted publisher before the first publish (look at the current documentation of `npm trust` and of Trusted Publishing), you can skip this step: do step 3 first, and release `1.0.0-rc.1` through the workflow as described in step 4.

1. Set `version` in `package.json` to `1.0.0-rc.1`. In `CHANGELOG.md`, rename **Unreleased** to `[1.0.0-rc.1] - <date>` and add a new empty **Unreleased** above it. Commit this on `main`.
2. From a clean checkout of `main`, build, check and pack, then publish the packed file. Publishing the file from `pnpm pack` gives the same contents the workflow publishes; a bare `npm publish` would publish whatever happens to be in `dist/`.

   ```sh
   git status
   pnpm install --frozen-lockfile
   pnpm exec playwright install --with-deps
   pnpm check
   pnpm check:next
   pnpm build
   mkdir pack
   pnpm pack --pack-destination pack
   npm login
   npm publish pack/react-floating-windows-1.0.0-rc.1.tgz --tag next
   ```

   `git status` must show nothing to commit. `npm publish` asks for a one-time code from your authenticator.

3. Do not push a tag for this version. The workflow would try to publish the same number again, and fail.

This first version has no provenance, because it was not built by the workflow. That is why it is a release candidate on `next`: nobody who runs `npm install react-floating-windows` gets it, and every version on the `latest` tag comes from the workflow, with provenance.

Check the result with `npm view react-floating-windows dist-tags`. It lists `next: 1.0.0-rc.1`.

### 3. Add the trusted publisher on npmjs.com

Do this right before you push the tag of step 4, not earlier: a new trusted publisher that has not completed a publish within two days expires, and has to be deleted and created again.

1. On npmjs.com, open the package `react-floating-windows`, then Settings, then Trusted Publisher.
2. Choose GitHub Actions and fill in the fields exactly as written (they are case-sensitive):
   - Organization or user: `hazimalperata`
   - Repository: `react-floating-windows`
   - Workflow filename: `release.yml` (the file name only, with the extension)
   - Environment name: leave empty
3. Under allowed actions, allow both **npm publish** and **npm dist-tag**. The workflow publishes with `npm publish --tag`. npm's documentation lists the two as separate permissions and says the dist-tag permission is needed for `npm dist-tag`; it does not say whether `--tag` on publish needs it too. Allowing both from the start means the rehearsal in step 4 tests the real configuration. (`npm stage publish` is always allowed, but it waits for your approval with a one-time code, so the workflow does not use it.)
4. Save. npm does not check the settings when you save them, so a mistake shows up only when the workflow publishes (usually as `ENEEDAUTH`).

No npm token is created and nothing is stored in the repository's secrets. If you made a token for step 2, revoke it on npmjs.com under Access Tokens.

### 4. Rehearse the release with a release candidate

The first publish by the workflow is the first time the sign-in without a token, the provenance, the publish of a packed file and the GitHub release are all used for real, so it must not be `1.0.0`. Release `1.0.0-rc.2` first, following **Each release** below: set `version` to `1.0.0-rc.2`, add `## [1.0.0-rc.2] - <date>` to `CHANGELOG.md` with at least one line under it, commit, push, tag `v1.0.0-rc.2` and push the tag. It lands on the `next` tag.

Then check it:

```sh
npm view react-floating-windows dist-tags
```

`dist-tags` must show `next: 1.0.0-rc.2` and no `latest` yet, the package page on npmjs.com must show the provenance badge, and the GitHub release must exist, marked as a pre-release, with the tarball attached. Only when all of that is right, release `1.0.0` the same way. If something fails, see **If a release fails**.

### 5. Deprecate the old package

Do this after `1.0.0` is out, not before. It tells everyone who still installs `react-window-modals` where to go. Every published version needs the message, and the pre-releases are not matched by `@*`, so list them:

```sh
npm view react-window-modals versions --json
for v in 0.1.0-beta.1 0.1.0-beta.2 0.1.0-beta.3 0.1.0-beta.4 0.1.0 0.1.1 0.1.2 0.2.0; do
  npm deprecate "react-window-modals@$v" "Renamed to react-floating-windows, a new API. Migration guide: https://github.com/hazimalperata/react-floating-windows/blob/main/docs/MIGRATION.md"
done
```

If the first command lists a version that is not in the loop, add it. If npm asks for a one-time code each time, add `--otp=<code>` to the `npm deprecate` line. Check with `npm view react-window-modals deprecated`.

### 6. Update the project page on your website

Change these on the page of the project:

- the title (`react-floating-windows`)
- the link to the package on npm
- the description
- the import in the code sample (`import { ... } from "react-floating-windows"`)
- a redirect from the old address to the new one, if the address of the page changes

### 7. Turn on private vulnerability reporting

On GitHub, open Settings, then Code security, and turn on Private vulnerability reporting. `SECURITY.md` tells people to report problems there.

## Each release

The tag must point at a commit on `main`. The workflow does not check this, so check it yourself before you push the tag: after `git push origin main`, `git branch -r --contains v1.0.1` (once the tag exists) must list `origin/main`.

Wait for a release to finish before you push the next tag. GitHub keeps one running and one waiting run of this workflow, and a newer waiting run replaces an older waiting one, so two tags pushed close together can lose the first release.

1. In `package.json`, set `version` to the new version, for example `1.0.1`. A release candidate is `1.0.0-rc.2`: it is published to the `next` tag, and the GitHub release is marked as a pre-release.
2. In `CHANGELOG.md`, rename **Unreleased** to the version with the date (`## [1.0.1] - 2027-02-01`), add a new empty `## [Unreleased]` above it, and update the link definitions at the bottom of the file. The text under the version is the text of the GitHub release, and it must not be empty.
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

5. On GitHub, open the Actions tab and watch the workflow named Release. It checks that the tag, `package.json` and `CHANGELOG.md` agree (this takes seconds, and nothing has been published if it fails), runs `pnpm check` and `pnpm check:next`, packs the tarball, publishes that tarball to npm with provenance, and creates the GitHub release with the tarball attached.
6. Check the result:

   ```sh
   npm view react-floating-windows dist-tags
   npm view react-floating-windows@1.0.1 version
   ```

   Open the package page on npmjs.com (it shows a provenance badge) and the release page on GitHub.

To try the workflow without publishing, open the Actions tab, choose Release, and run it from the `main` branch with Run workflow. A manual run builds, checks and uploads the tarball as an artifact, and never publishes or creates a release.

## If a release fails

- **The workflow stops before the publish step** (the versions disagree, a check fails): nothing has been published. Fix the cause. If the tag is wrong, delete it locally and on GitHub (`git tag -d v1.0.1`, then `git push origin :refs/tags/v1.0.1`), commit the fix on `main`, and tag again.
- **npm published the version, but the GitHub release is missing:** the version is on npm for good, so do not tag or publish it again. Create the release by hand from the same notes:

  ```sh
  node scripts/release-notes.mjs v1.0.1 notes.md
  gh release create v1.0.1 --title v1.0.1 --notes-file notes.md --verify-tag
  ```

  Add `--prerelease` for a release candidate.

- **The publish step fails with `ENEEDAUTH`:** the trusted publisher does not match, and nothing was published. Check the owner, the repository and the file name `release.yml` on npmjs.com, that **npm publish** (and **npm dist-tag**) is allowed, and that the repository was renamed (step 1). Then run it again for the same tag: open the failed run on the Actions tab and choose Re-run failed jobs. No new tag and no new version are needed. If the two days of a new trusted publisher have passed, delete it on npmjs.com and add it again first.
- **A version that was published is wrong:** never reuse its number. Publish the next one, and if needed run `npm deprecate "react-floating-windows@1.0.1" "Broken, use 1.0.2"`.

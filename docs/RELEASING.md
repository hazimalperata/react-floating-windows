# Releasing

How a version of react-floating-windows gets to npm. The first part is done once, in order. The second part is done for every release.

A version number that has been published to npm can never be used again, even if you remove the package. Check each step before you go on to the next.

## One-time setup

Four of these steps are settings that only the owner of the repository and of the npm package can change: the repository name, the trusted publisher on npmjs.com, private vulnerability reporting, and the deprecation of the old package.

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

npm does not let you set up a trusted publisher for a package that does not exist yet. Publish the first version of `react-floating-windows` from your own machine, as a release candidate on the `next` tag:

1. Set `version` in `package.json` to `1.0.0-rc.1`. In `CHANGELOG.md`, rename **Unreleased** to `[1.0.0-rc.1] - <date>` and add a new empty **Unreleased** above it. Commit this on `main`.
2. From a clean checkout of `main`:

   ```sh
   git status
   pnpm install --frozen-lockfile
   pnpm exec playwright install --with-deps
   pnpm check
   pnpm check:next
   npm login
   npm publish --tag next
   ```

   `git status` must show nothing to commit. `npm publish` asks for a one-time code from your authenticator.

3. Do not push a tag for this version. The workflow would try to publish the same number again, and fail.

This first version has no provenance, because it was not built by the workflow. That is why it is a release candidate on `next`: nobody who runs `npm install react-floating-windows` gets it, and every version on `latest` comes from the workflow.

Check the result with `npm view react-floating-windows dist-tags`. It lists `next: 1.0.0-rc.1`.

### 3. Add the trusted publisher on npmjs.com

Do this right before you push the first tag, not earlier: a new trusted publisher that has not completed a publish within two days expires, and has to be deleted and created again.

1. On npmjs.com, open the package `react-floating-windows`, then Settings, then Trusted Publisher.
2. Choose GitHub Actions and fill in the fields exactly as written (they are case-sensitive):
   - Organization or user: `hazimalperata`
   - Repository: `react-floating-windows`
   - Workflow filename: `release.yml` (the file name only, with the extension)
   - Environment name: leave empty
3. Allow the action **npm publish**. The workflow runs `npm publish` with `--tag`; if the first run stops with an error about the tag, also allow **npm dist-tag** and run the workflow again.
4. Save. npm does not check the settings when you save them, so a mistake shows up only when the workflow publishes (usually as `ENEEDAUTH`).

No npm token is created and nothing is stored in the repository's secrets. If you made a token for step 2, revoke it on npmjs.com under Access Tokens.

### 4. Deprecate the old package

Do this after `1.0.0` is out, not before. It tells everyone who still installs `react-window-modals` where to go. Every published version needs the message, and the pre-releases are not matched by `@*`, so list them:

```sh
npm view react-window-modals versions --json
for v in 0.1.0-beta.1 0.1.0-beta.2 0.1.0-beta.3 0.1.0-beta.4 0.1.0 0.1.1 0.1.2 0.2.0; do
  npm deprecate "react-window-modals@$v" "Renamed to react-floating-windows, a new API. Migration guide: https://github.com/hazimalperata/react-floating-windows/blob/main/docs/MIGRATION.md"
done
```

If the first command lists a version that is not in the loop, add it. If npm asks for a one-time code each time, add `--otp=<code>` to the `npm deprecate` line. Check with `npm view react-window-modals deprecated`.

### 5. Update the project page on your website

Change these on the page of the project:

- the title (`react-floating-windows`)
- the link to the package on npm
- the description
- the import in the code sample (`import { ... } from "react-floating-windows"`)
- a redirect from the old address to the new one, if the address of the page changes

### 6. Turn on private vulnerability reporting

On GitHub, open Settings, then Code security, and turn on Private vulnerability reporting. `SECURITY.md` tells people to report problems there.

## Each release

The tag must point at a commit on `main`. The workflow does not check this, so check it yourself before you push the tag.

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
   git push origin v1.0.1
   ```

   Pushing a tag that starts with `v` starts the release. The tag is `v` followed by the exact version in `package.json`.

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

- **The publish step fails with `ENEEDAUTH`:** the trusted publisher does not match. Check the owner, the repository and the file name `release.yml` on npmjs.com, that **npm publish** is allowed, and that the repository was renamed (step 1).
- **A version that was published is wrong:** never reuse its number. Publish the next one, and if needed run `npm deprecate "react-floating-windows@1.0.1" "Broken, use 1.0.2"`.

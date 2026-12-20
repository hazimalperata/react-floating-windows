// Release checks and notes, for the release workflow (.github/workflows/release.yml).
//
//   node scripts/release-notes.mjs <tag> <notes file>
//
// Reads package.json and CHANGELOG.md from the repository root and checks that the tag, the
// package version and the changelog agree. If they do, it writes the changelog section of the
// version to the notes file and, when GITHUB_OUTPUT is set, appends `dist-tag=<latest|next>` and
// `prerelease=<true|false>` to the file it names. If they do not, it prints why on stderr, writes
// nothing and exits 1. A published version number cannot be used again, so this runs before
// anything is published. RELEASE_NOTES_ROOT replaces the repository root (the tests use it).
// Node standard library only.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// MAJOR.MINOR.PATCH, optionally followed by -prerelease and +build (Semantic Versioning).
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * The text of the changelog section for a version, without its heading, up to the next section
 * or the link definitions at the end of the file. "" when there is no such section.
 * @param {string} changelog
 * @param {string} version
 * @returns {string}
 */
export function sectionFor(changelog, version) {
  const lines = changelog.replace(/\r\n?/g, "\n").split("\n");
  // The version is compared as text, not built into a pattern: its dots are literal and the
  // whole version must match.
  const start = lines.findIndex((line) => {
    const match = /^##\s+\[([^\]]+)\]/.exec(line);
    return match !== null && match[1] === version;
  });
  if (start === -1) return "";
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line) || /^\[[^\]]+\]:\s/.test(line)) break;
    body.push(line);
  }
  return body.join("\n").trim();
}

/**
 * Where a version is published: a pre-release (anything after a hyphen) goes to `next`, so that
 * `npm install` without a tag never picks it up.
 * @param {string} version
 * @returns {"latest" | "next"}
 */
export function distTagFor(version) {
  return /^\d+\.\d+\.\d+-/.test(version) ? "next" : "latest";
}

/**
 * @param {{ tag: string; packageVersion: string; changelog: string }} input
 * @returns {{ ok: true; version: string; distTag: "latest" | "next"; notes: string } | { ok: false; error: string }}
 */
export function checkRelease({ tag, packageVersion, changelog }) {
  if (!tag.startsWith("v")) {
    return { ok: false, error: `The tag "${tag}" does not start with "v". Tags look like v1.0.0.` };
  }
  const version = tag.slice(1);
  if (!VERSION.test(version)) {
    return { ok: false, error: `The tag "${tag}" is not a version. Tags look like v1.0.0.` };
  }
  if (version !== packageVersion) {
    return {
      ok: false,
      error: `The tag is ${tag}, so the version is ${version}, but package.json says ${packageVersion}. Fix the version in package.json or tag the right commit.`,
    };
  }
  const notes = sectionFor(changelog, version);
  if (notes === "") {
    return {
      ok: false,
      error: `CHANGELOG.md has no text under a heading "## [${version}]". Rename Unreleased to the version and write the notes first.`,
    };
  }
  return { ok: true, version, distTag: distTagFor(version), notes };
}

function main(argv) {
  const [tag, notesFile] = argv;
  if (!tag || !notesFile) {
    console.error("Usage: node scripts/release-notes.mjs <tag> <notes file>");
    return 1;
  }
  const root = process.env.RELEASE_NOTES_ROOT
    ? resolve(process.env.RELEASE_NOTES_ROOT)
    : resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const packageVersion = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
  const result = checkRelease({ tag, packageVersion, changelog });
  if (!result.ok) {
    console.error(result.error);
    return 1;
  }
  writeFileSync(notesFile, `${result.notes}\n`);
  const prerelease = result.distTag === "next";
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `dist-tag=${result.distTag}\nprerelease=${prerelease}\n`,
    );
  }
  console.log(`Release ${result.version}: dist-tag ${result.distTag}, pre-release ${prerelease}.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}

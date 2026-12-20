import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkRelease, distTagFor, sectionFor } from "../../scripts/release-notes.mjs";

const script = fileURLToPath(new URL("../../scripts/release-notes.mjs", import.meta.url));

const changelog = `# Changelog

Notable changes.

## [Unreleased]

### Added

- Something not released yet.

## [1.0.0] - 2027-01-10

### Added

- The first stable version.

### Fixed

- A bug.

## [1.0.0-rc.10] - 2027-01-05

- The tenth candidate.

## [1x0.0-rc.1] - 2027-01-01

- Not a real version, but it must not be taken for 1.0.0-rc.1.

## [1.0.0-rc.1] - 2026-12-20

- The first candidate.

## [0.9.0] - 2026-11-01

### Changed

- The last version in the file.

[Unreleased]: https://github.com/example/example/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/example/example/compare/v1.0.0-rc.10...v1.0.0
[0.9.0]: https://github.com/example/example/releases/tag/v0.9.0
`;

describe("distTagFor", () => {
  it("is latest for a plain version", () => {
    expect(distTagFor("1.0.0")).toBe("latest");
    expect(distTagFor("12.4.9")).toBe("latest");
  });

  it("is next for a pre-release", () => {
    expect(distTagFor("1.0.0-rc.1")).toBe("next");
    expect(distTagFor("1.1.0-beta.2")).toBe("next");
    expect(distTagFor("2.0.0-next.0")).toBe("next");
  });
});

describe("sectionFor", () => {
  it("returns the body of a section without its heading and without the next section", () => {
    const body = sectionFor(changelog, "1.0.0");
    expect(body).toBe("### Added\n\n- The first stable version.\n\n### Fixed\n\n- A bug.");
    expect(body).not.toContain("## [");
    expect(body).not.toContain("tenth candidate");
  });

  it("stops the last version before the link definitions", () => {
    expect(sectionFor(changelog, "0.9.0")).toBe("### Changed\n\n- The last version in the file.");
  });

  it("matches the whole version, with literal dots", () => {
    expect(sectionFor(changelog, "1.0.0-rc.1")).toBe("- The first candidate.");
    expect(sectionFor(changelog, "1.0.0-rc.10")).toBe("- The tenth candidate.");
    expect(sectionFor(changelog, "1x0.0-rc.1")).toContain("must not be taken");
  });

  it("returns an empty string for a version with no section", () => {
    expect(sectionFor(changelog, "2.0.0")).toBe("");
    expect(sectionFor(changelog, "1.0")).toBe("");
    expect(sectionFor(changelog, "Unreleased-nope")).toBe("");
  });

  it("reads a file with Windows line endings", () => {
    const crlf = changelog.replaceAll("\n", "\r\n");
    expect(sectionFor(crlf, "0.9.0")).toBe("### Changed\n\n- The last version in the file.");
  });
});

describe("checkRelease", () => {
  it("fails when the tag and the package version differ, and names both", () => {
    const result = checkRelease({ tag: "v1.0.1", packageVersion: "1.0.0", changelog });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("v1.0.1");
      expect(result.error).toContain("1.0.0");
    }
  });

  it("fails when the tag does not start with v", () => {
    const result = checkRelease({ tag: "1.0.0", packageVersion: "1.0.0", changelog });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("1.0.0");
  });

  it("fails when the tag is not a version", () => {
    expect(checkRelease({ tag: "vfoo", packageVersion: "foo", changelog }).ok).toBe(false);
  });

  it("fails when the changelog has no section for the version", () => {
    const result = checkRelease({ tag: "v2.0.0", packageVersion: "2.0.0", changelog });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("2.0.0");
  });

  it("fails when the section is empty", () => {
    const empty = "# Changelog\n\n## [2.0.0] - 2027-02-01\n\n## [1.0.0] - 2027-01-10\n\n- Text.\n";
    const result = checkRelease({ tag: "v2.0.0", packageVersion: "2.0.0", changelog: empty });
    expect(result.ok).toBe(false);
  });

  it("succeeds with the notes, the version and the dist-tag", () => {
    const result = checkRelease({ tag: "v1.0.0", packageVersion: "1.0.0", changelog });
    expect(result).toEqual({
      ok: true,
      version: "1.0.0",
      distTag: "latest",
      notes: "### Added\n\n- The first stable version.\n\n### Fixed\n\n- A bug.",
    });
  });

  it("puts a release candidate on next", () => {
    const result = checkRelease({ tag: "v1.0.0-rc.1", packageVersion: "1.0.0-rc.1", changelog });
    expect(result.ok && result.distTag).toBe("next");
  });
});

describe("as a command", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "release-notes-"));
    writeFileSync(join(dir, "CHANGELOG.md"), changelog);
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function run(tag: string, version: string) {
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", version }));
    const notes = join(dir, "notes.md");
    const output = join(dir, "output.txt");
    const result = spawnSync(process.execPath, [script, tag, notes], {
      encoding: "utf8",
      env: { ...process.env, RELEASE_NOTES_ROOT: dir, GITHUB_OUTPUT: output },
    });
    return { result, notes, output };
  }

  it("writes the notes and the two output lines, and exits 0", () => {
    const { result, notes, output } = run("v1.0.0-rc.1", "1.0.0-rc.1");
    expect(result.status).toBe(0);
    expect(readFileSync(notes, "utf8")).toBe("- The first candidate.\n");
    expect(readFileSync(output, "utf8")).toBe("dist-tag=next\nprerelease=true\n");
  });

  it("reports a stable version as latest and not a pre-release", () => {
    const { result, output } = run("v1.0.0", "1.0.0");
    expect(result.status).toBe(0);
    expect(readFileSync(output, "utf8")).toBe("dist-tag=latest\nprerelease=false\n");
  });

  it("exits 1 and writes nothing when the versions disagree", () => {
    const { result, notes, output } = run("v1.0.1", "1.0.0");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("v1.0.1");
    expect(result.stderr).toContain("1.0.0");
    expect(existsSync(notes)).toBe(false);
    expect(existsSync(output)).toBe(false);
  });

  it("exits 1 when it is not given a tag and a file", () => {
    const result = spawnSync(process.execPath, [script], {
      encoding: "utf8",
      env: { ...process.env, RELEASE_NOTES_ROOT: dir },
    });
    expect(result.status).toBe(1);
  });
});

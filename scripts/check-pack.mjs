// Packs the package as `pnpm publish` would, then checks what is in the tarball: only the files
// meant to ship, the files the `exports` map points to, no source maps, no tests, no runtime
// dependencies, the client boundary where it belongs, and a core entry that loads on its own.
// Node standard library only. Exits non-zero, with every problem listed, if anything is wrong.
import { execFileSync, execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_NAME = "react-floating-windows";
const TOP_LEVEL_FILES = new Set(["package.json", "README.md", "LICENSE", "CHANGELOG.md"]);
const REQUIRED_FILES = [
  "dist/index.js",
  "dist/index.d.ts",
  "dist/core/index.js",
  "dist/core/index.d.ts",
];
const CORE_EXPORTS = ["createWindowManager", "parseLayout"];

const problems = [];
const problem = (message) => problems.push(message);

// Collects every file path an `exports` map points to.
function exportTargets(value, found = []) {
  if (typeof value === "string") found.push(value);
  else if (value !== null && typeof value === "object") {
    for (const inner of Object.values(value)) exportTargets(inner, found);
  }
  return found;
}

function run(command, args, options) {
  return execFileSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
}

function listFiles(dir, prefix = "") {
  const found = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) found.push(...listFiles(dir, relative));
    else found.push(relative);
  }
  return found;
}

const scratch = mkdtempSync(join(tmpdir(), "rfw-"));
try {
  const packDir = join(scratch, "p");
  const unpackDir = join(scratch, "u");
  mkdirSync(packDir);
  mkdirSync(unpackDir);

  execSync(`pnpm pack --pack-destination "${packDir}"`, {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  }); // a string: pnpm is a .cmd shim on Windows
  const tarball = readdirSync(packDir).find((file) => file.endsWith(".tgz"));
  if (tarball === undefined) throw new Error("pnpm pack made no tarball");

  // Relative names and a working directory: a drive letter in a tar argument is read as a host.
  run("tar", ["-xzf", `../p/${tarball}`], { cwd: unpackDir });
  const packageDir = join(unpackDir, "package");
  const files = listFiles(packageDir);

  // 1. Only what is meant to ship.
  for (const file of files) {
    if (!TOP_LEVEL_FILES.has(file) && !file.startsWith("dist/")) {
      problem(
        `the tarball holds ${file}, which is not meant to ship (allowed: package.json, README.md, LICENSE, CHANGELOG.md and dist/)`,
      );
    }
  }
  // 2. The files that must be there.
  for (const required of REQUIRED_FILES) {
    if (!files.includes(required)) problem(`the tarball lacks ${required}`);
  }
  // 3. No source maps, tests or fixtures.
  for (const file of files) {
    if (file.endsWith(".map")) problem(`the tarball holds a source map: ${file}`);
    if (
      file.startsWith("dist/") &&
      /(\.(test|spec)\.|(^|\/)(__tests__|tests?|fixtures?)\/)/.test(file)
    ) {
      problem(`the tarball holds a test or a fixture: ${file}`);
    }
  }

  // 4. The manifest.
  const manifest = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
  if (manifest.name !== EXPECTED_NAME) {
    problem(`the tarball's package.json is named ${manifest.name}, not ${EXPECTED_NAME}`);
  }
  const dependencies = Object.keys(manifest.dependencies ?? {});
  if (dependencies.length > 0) {
    problem(`the tarball's package.json has runtime dependencies: ${dependencies.join(", ")}`);
  }
  for (const target of exportTargets(manifest.exports)) {
    if (!files.includes(target.replace(/^\.\//, ""))) {
      problem(`the exports map points to ${target}, which is not in the tarball`);
    }
  }

  // 5. The client boundary, on what ships.
  const startsWithDirective = (file) =>
    /^\s*(["'])use client\1/.test(readFileSync(join(packageDir, file), "utf8"));
  if (files.includes("dist/index.js") && startsWithDirective("dist/index.js")) {
    problem(
      'dist/index.js starts with a "use client" directive; it must not, or Server Components cannot read the parts',
    );
  }
  const clientFiles = files.filter(
    (file) => file.startsWith("dist/") && file.endsWith(".js") && startsWithDirective(file),
  );
  if (clientFiles.length === 0) problem('no file under dist/ starts with a "use client" directive');

  // 6. The core entry loads on its own: plain node, no node_modules anywhere above, so an import
  // of react (or anything else) fails.
  if (files.includes("dist/core/index.js")) {
    const probe = join(unpackDir, "probe.mjs");
    writeFileSync(
      probe,
      [
        `const core = await import(${JSON.stringify(pathToFileURL(join(packageDir, "dist/core/index.js")).href)});`,
        `const missing = ${JSON.stringify(CORE_EXPORTS)}.filter((name) => typeof core[name] !== "function");`,
        `if (missing.length > 0) { console.error("dist/core/index.js does not export " + missing.join(", ")); process.exit(2); }`,
        "",
      ].join("\n"),
    );
    try {
      run(process.execPath, [probe], { cwd: unpackDir });
    } catch (error) {
      const output = `${error.stderr ?? ""}${error.stdout ?? ""}`
        .trim()
        .split("\n")
        .slice(0, 6)
        .join("\n");
      problem(`importing dist/core/index.js from the tarball failed:\n${output}`);
    }
  }

  if (problems.length === 0) {
    console.log(`check-pack: ${tarball} holds ${files.length} files and passes`);
  }
} catch (error) {
  problem(`the check could not run: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`check-pack failed:\n${problems.map((message) => `  - ${message}`).join("\n")}`);
  process.exit(1);
}

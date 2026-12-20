// Verifies the built package: the React entry has no directive and only re-exports, the modules it
// takes parts and hooks from are client modules, the server-reachable part of the package (the
// entry and the core) has neither the directive nor React, and the declarations type-check for a
// consumer.
//
// Usage: node scripts/check-dist.mjs [distDir]. The optional directory lets the check be run on
// a modified copy of `dist` to prove it can fail.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(process.argv[2] ?? join(root, "dist"));
const errors = [];

const hasDirective = (source) => /^\s*["']use client["'];?/.test(source);
const specifier = /(?:\b(?:from|import)\s*\(?\s*)["']([^"']+)["']/g;
const name = (file) => relative(dist, file).replaceAll("\\", "/");

function read(file) {
  return readFileSync(file, "utf8");
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

// The relative imports of a file, resolved; the bare ones are returned as given.
function importsOf(file) {
  const relativeImports = [];
  const bare = [];
  for (const match of read(file).matchAll(specifier)) {
    const target = match[1];
    if (target.startsWith(".")) relativeImports.push(resolve(dirname(file), target));
    else bare.push(target);
  }
  return { relativeImports, bare };
}

// Every file reachable from `start` by relative imports, without going through a file for which
// `stopAt` is true (such a file is included but not followed).
function reach(start, stopAt = () => false) {
  const seen = new Set();
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    if (stopAt(file)) continue;
    queue.push(...importsOf(file).relativeImports);
  }
  return seen;
}

// The names a JS or declaration file exports: its export lists (`a as b` counts as `b`, `type`
// is dropped) and its exported declarations.
function exportedNames(file) {
  const names = new Set();
  const source = read(file);
  for (const block of source.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of block[1].split(",")) {
      const exportedName = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)
        .pop();
      if (exportedName) names.add(exportedName);
    }
  }
  for (const match of source.matchAll(
    /export\s+(?:declare\s+)?(?:function|const|class|type|interface)\s+(\w+)/g,
  )) {
    names.add(match[1]);
  }
  return names;
}

// The core's values that the React entry re-exports; every other core value is the core entry's.
const REACT_CORE_VALUES = ["createWindowManager", "getWindow", "parseLayout"];

const entryFile = join(dist, "index.js");
const coreEntryFile = join(dist, "core/index.js");

for (const file of ["index.d.ts", "core/index.d.ts"]) {
  if (!existsSync(join(dist, file))) errors.push(`dist/${file} is missing`);
}
for (const file of [entryFile, coreEntryFile]) {
  if (!existsSync(file)) errors.push(`dist/${name(file)} is missing`);
}

// Every relative import, in the code and in the declarations, resolves to a file.
if (existsSync(dist)) {
  for (const file of walk(dist).filter((f) => /\.(js|d\.ts)$/.test(f))) {
    for (const target of importsOf(file).relativeImports) {
      // A declaration file names its neighbour with the .js extension.
      const found = file.endsWith(".d.ts") ? target.replace(/\.js$/, ".d.ts") : target;
      if (!existsSync(found))
        errors.push(`dist/${name(file)} imports ${name(target)}, which is missing`);
    }
  }
}

if (existsSync(entryFile) && existsSync(coreEntryFile)) {
  const entrySource = read(entryFile);
  const isCore = (file) => name(file).startsWith("core/");

  // The entry has no directive and no code of its own: only imports and one export list.
  if (hasDirective(entrySource)) {
    errors.push('dist/index.js begins with the "use client" directive');
  }
  const leftover = entrySource
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/^\s*import\s[^;]*;\s*$/gm, "")
    .replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, "")
    .trim();
  if (leftover !== "") {
    errors.push(`dist/index.js has code of its own besides re-exports: ${leftover.slice(0, 60)}`);
  }

  const entryImports = importsOf(entryFile).relativeImports;
  const clientImports = entryImports.filter((file) => !isCore(file));
  if (clientImports.length === 0) {
    errors.push("dist/index.js imports no React module, so parts and hooks are not exported");
  }
  // Every module the entry takes a part or a hook from starts with the directive. Without it,
  // a Server Component that uses `WindowManager.Root` fails to build.
  for (const file of clientImports) {
    if (!existsSync(file)) continue;
    if (!hasDirective(read(file))) {
      errors.push(
        `dist/${name(file)} is re-exported by the entry but does not begin with "use client"`,
      );
    }
  }
  // Exactly the parts, the hooks and the three core values a React user calls. The geometry
  // helpers and the `DEFAULT_*` constants are the core entry's alone.
  const exported = exportedNames(entryFile);
  const coreValues = exportedNames(coreEntryFile);
  const wanted = [
    "WindowManager",
    "Window",
    "useWindow",
    "useWindowManager",
    "useWindows",
    ...REACT_CORE_VALUES,
  ];
  for (const exportedName of wanted) {
    if (!exported.has(exportedName)) errors.push(`dist/index.js does not export ${exportedName}`);
  }
  for (const exportedName of exported) {
    if (!wanted.includes(exportedName)) {
      errors.push(
        coreValues.has(exportedName)
          ? `dist/index.js exports the core's ${exportedName}, which belongs to react-floating-windows/core only`
          : `dist/index.js exports ${exportedName}, which is not part of its API`,
      );
    }
  }
  for (const exportedName of REACT_CORE_VALUES) {
    if (!coreValues.has(exportedName)) {
      errors.push(`dist/core/index.js does not export ${exportedName}`);
    }
  }

  // What a server can reach: the entry and everything below it, not going into client modules.
  // None of it may have the directive or import React; the core entry and the core directory
  // are held to the same rule.
  const serverSide = reach(entryFile, (file) => file !== entryFile && hasDirective(read(file)));
  for (const file of reach(coreEntryFile)) serverSide.add(file);
  for (const file of walk(join(dist, "core")).filter((f) => f.endsWith(".js")))
    serverSide.add(file);
  for (const file of serverSide) {
    if (!existsSync(file)) continue;
    const isClientModule = hasDirective(read(file));
    if (isClientModule && file !== entryFile) {
      if (isCore(file)) errors.push(`dist/${name(file)} contains the "use client" directive`);
      continue;
    }
    for (const target of importsOf(file).bare) {
      if (/^react(-dom)?(\/|$)/.test(target)) {
        errors.push(`dist/${name(file)} imports "${target}" and a Server Component can reach it`);
      }
    }
  }

  // One copy of the core: the core modules the entry and the client modules import are the files
  // behind `core/index.js`, not a second bundle of the same code.
  const coreFiles = reach(coreEntryFile);
  const stray = [];
  for (const file of walk(dist).filter((f) => f.endsWith(".js"))) {
    for (const target of importsOf(file).relativeImports) {
      if (isCore(target) && !coreFiles.has(target)) stray.push(`${name(file)} -> ${name(target)}`);
    }
  }
  if (stray.length > 0) {
    errors.push(`core modules not reachable from core/index.js are used: ${stray.join(", ")}`);
  }
  const definitions = walk(dist).filter(
    (file) => file.endsWith(".js") && /\bconst DEFAULT_SIZE\s*=/.test(read(file)),
  );
  if (definitions.length !== 1) {
    errors.push(
      `DEFAULT_SIZE is defined in ${definitions.length} files (${definitions.map(name).join(", ")}), expected 1`,
    );
  }

  // No file is left over that nothing reaches.
  const everything = reach(entryFile);
  for (const file of coreFiles) everything.add(file);
  for (const file of walk(dist).filter((f) => f.endsWith(".js"))) {
    if (!everything.has(file)) errors.push(`dist/${name(file)} is not reachable from either entry`);
  }
}

// Every type of the core is exported by the React entry's declarations too, and of the core's
// values only the three the JS exports.
const coreTypes = join(dist, "core/index.d.ts");
const reactTypes = join(dist, "index.d.ts");
if (existsSync(coreTypes) && existsSync(reactTypes) && existsSync(coreEntryFile)) {
  const have = exportedNames(reactTypes);
  const coreValues = exportedNames(coreEntryFile);
  const coreTypeNames = [...exportedNames(coreTypes)].filter(
    (typeName) => !coreValues.has(typeName),
  );
  const missing = coreTypeNames.filter((typeName) => !have.has(typeName));
  if (missing.length > 0) {
    errors.push(`dist/index.d.ts does not export the core's ${missing.join(", ")}`);
  }
  const extra = [...coreValues].filter(
    (valueName) => have.has(valueName) && !REACT_CORE_VALUES.includes(valueName),
  );
  if (extra.length > 0) {
    errors.push(`dist/index.d.ts exports the core's ${extra.join(", ")}, which the JS does not`);
  }
}

// The declarations type-check for a consumer, under both module resolutions that read `exports`.
if (errors.length === 0) {
  const scratch = mkdtempSync(join(tmpdir(), "rwm-dist-"));
  try {
    const packageDir = join(scratch, "node_modules/react-floating-windows");
    mkdirSync(join(scratch, "node_modules/@types"), { recursive: true });
    cpSync(dist, join(packageDir, "dist"), { recursive: true });
    cpSync(join(root, "package.json"), join(packageDir, "package.json"));
    // Junctions need no privileges on Windows; elsewhere the type is ignored.
    symlinkSync(
      join(root, "node_modules/@types/react"),
      join(scratch, "node_modules/@types/react"),
      "junction",
    );
    writeFileSync(join(scratch, "package.json"), '{ "type": "module" }\n');
    writeFileSync(
      join(scratch, "consumer.ts"),
      [
        'import { WindowManager, Window, useWindow, parseLayout } from "react-floating-windows";',
        'import { createWindowManager } from "react-floating-windows/core";',
        "export const parts = [WindowManager.Root, WindowManager.Boundary, Window.Root, Window.Frame];",
        "export const hooks = [useWindow, parseLayout, createWindowManager];",
        "",
      ].join("\n"),
    );
    const tsc = join(root, "node_modules/typescript/bin/tsc");
    for (const [moduleKind, resolution] of [
      ["esnext", "bundler"],
      ["nodenext", "nodenext"],
    ]) {
      const result = spawnSync(
        process.execPath,
        [
          tsc,
          "--noEmit",
          "--strict",
          "--target",
          "es2022",
          "--module",
          moduleKind,
          "--moduleResolution",
          resolution,
          "consumer.ts",
        ],
        { cwd: scratch, encoding: "utf8" },
      );
      if (result.status !== 0) {
        errors.push(
          `consumer type check (${resolution}) failed:\n${result.stdout}${result.stderr}`,
        );
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (errors.length > 0) {
  console.error(errors.map((message) => `check-dist: ${message}`).join("\n"));
  process.exit(1);
}
console.log("check-dist: ok");

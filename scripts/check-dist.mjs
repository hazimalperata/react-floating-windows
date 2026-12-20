// Verifies the built package: the React entry is a client module, the core entry is not and
// does not pull in React, and both type declaration files exist.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const dist = resolve(import.meta.dirname, "../dist");
const directive = /^["']use client["'];?/;
const errors = [];

function read(file) {
  return readFileSync(file, "utf8");
}

for (const file of ["index.d.ts", "core/index.d.ts"]) {
  if (!existsSync(resolve(dist, file))) errors.push(`dist/${file} is missing`);
}

const reactEntry = resolve(dist, "index.js");
if (!existsSync(reactEntry)) {
  errors.push("dist/index.js is missing");
} else if (!directive.test(read(reactEntry))) {
  errors.push('dist/index.js does not begin with the "use client" directive');
}

// Follow the core entry's relative imports and check every file it reaches.
const specifier = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;
const seen = new Set();
const queue = [resolve(dist, "core/index.js")];
while (queue.length > 0) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  if (!existsSync(file)) {
    errors.push(`${file} is missing`);
    continue;
  }
  const source = read(file);
  const name = file.slice(dist.length - 4).replaceAll("\\", "/");
  if (/(?:^|\n)\s*["']use client["']/.test(source)) {
    errors.push(`${name} contains the "use client" directive`);
  }
  for (const match of source.matchAll(specifier)) {
    const target = match[1];
    if (/^react(-dom)?(\/|$)/.test(target)) {
      errors.push(`${name} imports "${target}"`);
    } else if (target.startsWith(".")) {
      queue.push(resolve(dirname(file), target));
    }
  }
}

// The React entry re-exports the whole core surface, values and types, so that a React user never
// needs the core entry. Compares the names each declaration file exports.
function exportedNames(file) {
  const names = new Set();
  const source = read(file);
  for (const block of source.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of block[1].split(",")) {
      const name = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)
        .pop();
      if (name) names.add(name);
    }
  }
  for (const match of source.matchAll(
    /export\s+(?:declare\s+)?(?:function|const|class|type|interface)\s+(\w+)/g,
  )) {
    names.add(match[1]);
  }
  return names;
}
const coreTypes = resolve(dist, "core/index.d.ts");
const reactTypes = resolve(dist, "index.d.ts");
if (existsSync(coreTypes) && existsSync(reactTypes)) {
  const have = exportedNames(reactTypes);
  const missing = [...exportedNames(coreTypes)].filter((name) => !have.has(name));
  if (missing.length > 0) {
    errors.push(`dist/index.d.ts does not export the core's ${missing.join(", ")}`);
  }
}

if (errors.length > 0) {
  console.error(errors.map((message) => `check-dist: ${message}`).join("\n"));
  process.exit(1);
}
console.log(`check-dist: ok (${seen.size} file(s) reachable from the core entry)`);

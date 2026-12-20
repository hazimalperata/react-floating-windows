/**
 * The sizes the site and the README state must be the sizes the project's own size check measures.
 * The root must be built first (`pnpm build` at the root). Usage:
 * `node scripts/check-facts.mjs [--facts file] [--readme file]` (the files default to the real ones;
 * the options exist to prove the check fails on a changed copy).
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compareSizes, measuredSizes, sizesInFacts, sizesInReadme } from "./lib/facts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : resolve(process.argv[index + 1] ?? fallback);
}

const factsFile = option("--facts", join(root, "site", "src", "landing", "facts.ts"));
const readmeFile = option("--readme", join(root, "README.md"));

// The size check measures dist/, so a missing build is reported as such and not as a wrong size.
// Node runs the tool directly: starting pnpm needs a shell on Windows, and a shell mangles arguments.
const sizeLimit = join(root, "node_modules", "size-limit", "bin.js");
const run = spawnSync(process.execPath, [sizeLimit, "--json"], { cwd: root, encoding: "utf8" });
let report;
try {
  report = JSON.parse(run.stdout);
} catch {
  console.error("check-facts: the size check printed no JSON; is the root built (pnpm build)?");
  console.error(run.stdout + run.stderr);
  process.exit(1);
}

const problems = compareSizes({
  measured: measuredSizes(report),
  facts: sizesInFacts(readFileSync(factsFile, "utf8")),
  readme: sizesInReadme(readFileSync(readmeFile, "utf8")),
});

if (problems.length > 0) {
  console.error("check-facts: the stated sizes differ from the measured ones");
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log("check-facts: facts.ts and the README state the measured sizes");

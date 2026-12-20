// Writes src/content/docs/*.mdx from README.md and docs/MIGRATION.md through docs.map.mjs.
// The generated files are not committed; `dev` and `build` run this first.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import map from "../docs.map.mjs";
import { buildPages } from "./lib/markdown.mjs";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(site, "..");
const out = join(site, "src", "content", "docs");

const pages = buildPages(map, {
  readme: readFileSync(join(root, "README.md"), "utf8"),
  migration: readFileSync(join(root, "docs", "MIGRATION.md"), "utf8"),
  examples: readdirSync(join(root, "examples")),
});

mkdirSync(out, { recursive: true });
// A page that left the map must not linger from an earlier run.
const wanted = new Set(pages.map((page) => page.file));
for (const file of readdirSync(out)) {
  if (file.endsWith(".mdx") && !wanted.has(file)) rmSync(join(out, file));
}
for (const page of pages) {
  writeFileSync(join(out, page.file), page.content);
  console.log(`generate-docs: ${page.file}`);
}

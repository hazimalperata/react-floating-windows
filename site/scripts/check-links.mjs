/**
 * Walks the built site and checks every internal address: it starts with the base path, it lands
 * on a file of `dist`, and its `#fragment` exists in that page. Prints each failure with the page
 * it is on. Usage: `node scripts/check-links.mjs [dist-directory]`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BASE,
  checkAddressForm,
  checkBasePrefix,
  extractAnchors,
  extractReferences,
  resolveReference,
} from "./lib/links.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(process.argv[2] ?? join(here, "..", "dist"));

if (!existsSync(dist)) {
  console.error(`check-links: ${dist} does not exist; build the site first`);
  process.exit(1);
}

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

const files = walk(dist);
const pages = files.filter((file) => file.endsWith(".html"));
const known = new Set(files.map((file) => relative(dist, file).split(sep).join("/")));
const anchorCache = new Map();

function anchorsOf(file) {
  let anchors = anchorCache.get(file);
  if (!anchors) {
    anchors = extractAnchors(readFileSync(join(dist, file), "utf8"));
    anchorCache.set(file, anchors);
  }
  return anchors;
}

const failures = [];
let checked = 0;

for (const page of pages) {
  const relativePage = relative(dist, page).split(sep).join("/");
  // 404.html is served for any address; it may only carry root-relative or absolute ones (see
  // checkAddressForm), so the base is the right place to resolve from.
  const pagePath =
    relativePage === "404.html" ? BASE : BASE + relativePage.replace(/index\.html$/, "");
  for (const address of extractReferences(readFileSync(page, "utf8"))) {
    // A bare #fragment is on the page itself, also on 404.html, which is served from any address.
    const target = address.startsWith("#")
      ? { file: relativePage, fragment: decodeURIComponent(address.slice(1)) }
      : resolveReference(address, pagePath);
    const fail = (message) => failures.push(`${relativePage}: ${address}: ${message}`);
    // The form is checked before the skip: an external address cannot be empty or relative.
    if (!target.skip) checked += 1;
    const form = checkAddressForm(address, relativePage === "404.html");
    if (form) fail(form);
    if (target.skip) continue;
    const prefix = checkBasePrefix(address);
    if (prefix) fail(prefix);
    if (target.problem) {
      fail(target.problem);
      continue;
    }
    if (!known.has(target.file)) {
      fail(`no file ${target.file} in the build`);
      continue;
    }
    if (target.fragment !== "" && target.file.endsWith(".html")) {
      if (!anchorsOf(target.file).has(target.fragment)) {
        fail(`no #${target.fragment} in ${target.file}`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`check-links: ${failures.length} broken address(es)`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}
console.log(`check-links: ${checked} internal addresses on ${pages.length} pages, all resolve`);

/**
 * The pure parts of the link check: what a page refers to, and whether an address lands on a file
 * of the built site. The script that walks `dist` is `scripts/check-links.mjs`.
 */

export const BASE = "/react-floating-windows/";
export const ORIGIN = "https://hazimalperata.github.io";

/**
 * Text a page shows as code or runs as script can contain `href="..."` without being a link, so
 * the bodies of those elements go. Their opening tags stay: `<script src>` is a reference.
 */
function withoutCodeAndScripts(html) {
  return html.replace(
    /<(script|style|pre|code)\b([^>]*)>[\s\S]*?<\/\1>/gi,
    (_all, name, attributes) => `<${name}${attributes}></${name}>`,
  );
}

/** Attributes that carry an address; the islands' three are Astro's, and break hydration. */
const ADDRESS_ATTRIBUTES = [
  "href",
  "src",
  "poster",
  "component-url",
  "renderer-url",
  "before-hydration-url",
];

/** Every address attribute of a page (see ADDRESS_ATTRIBUTES), every `srcset` candidate, plus the site's own absolute addresses in `<meta content>`. */
export function extractReferences(html) {
  const text = withoutCodeAndScripts(html);
  const found = [];
  const attribute = new RegExp(
    `\\s(?:${ADDRESS_ATTRIBUTES.join("|")})=(?:"([^"]*)"|'([^']*)')`,
    "gi",
  );
  for (const match of text.matchAll(attribute)) {
    found.push(match[1] ?? match[2] ?? "");
  }
  // srcset is a list: "address descriptor, address descriptor".
  for (const match of text.matchAll(/\ssrcset=(?:"([^"]*)"|'([^']*)')/gi)) {
    for (const candidate of (match[1] ?? match[2] ?? "").split(",")) {
      const address = candidate.trim().split(/\s+/)[0];
      if (address) found.push(address);
    }
  }
  for (const match of text.matchAll(/<meta\b[^>]*\scontent="([^"]*)"/gi)) {
    if ((match[1] ?? "").startsWith(ORIGIN)) found.push(match[1] ?? "");
  }
  return found;
}

/** The ids and names a `#fragment` may point at. */
export function extractAnchors(html) {
  const text = withoutCodeAndScripts(html);
  const anchors = new Set();
  for (const match of text.matchAll(/\s(?:id|name)=(?:"([^"]*)"|'([^']*)')/gi)) {
    anchors.add(match[1] ?? match[2] ?? "");
  }
  return anchors;
}

export function isExternal(address) {
  if (address.startsWith(ORIGIN)) return false;
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(address);
}

/**
 * Resolves one reference found on `pagePath` (the page's address, such as
 * `/react-floating-windows/docs/`). Returns `{ skip: true }` for an external address, a problem
 * message, or the target as `{ file, fragment }` where `file` is relative to `dist`.
 */
export function resolveReference(address, pagePath) {
  if (address === "" || isExternal(address)) return { skip: true };
  const url = new URL(address, ORIGIN + pagePath);
  if (!url.pathname.startsWith(BASE)) {
    return { problem: `the address is outside ${BASE}` };
  }
  let path = decodeURIComponent(url.pathname.slice(BASE.length));
  if (path === "" || path.endsWith("/")) path += "index.html";
  const fragment = decodeURIComponent(url.hash.replace(/^#/, ""));
  return { file: path, fragment };
}

/** Root-relative addresses must carry the base path; the site is served below it. */
export function checkBasePrefix(address) {
  if (address.startsWith("/") && !address.startsWith("//") && !address.startsWith(BASE)) {
    return `the address does not start with ${BASE}`;
  }
  return null;
}

/**
 * Faults in the form of an address, whatever it resolves to. A bare `#` or a trailing `#` is a link
 * that goes nowhere. 404.html is served for any missing address at any depth, so a relative
 * address on it would resolve differently from case to case: only absolute and root-relative
 * ones, and fragments on the page itself, are safe there.
 */
export function checkAddressForm(address, onNotFoundPage) {
  if (address === "#" || (address.length > 1 && address.endsWith("#"))) {
    return "an empty fragment";
  }
  if (
    onNotFoundPage &&
    address !== "" &&
    !address.startsWith("#") &&
    !address.startsWith(BASE) &&
    !isExternal(address) &&
    !address.startsWith(ORIGIN)
  ) {
    return "a relative address on 404.html, which is served from any depth";
  }
  return null;
}

/**
 * The pure parts of the link check: what a page refers to, and whether an address lands on a file
 * of the built site. The script that walks `dist` is `scripts/check-links.mjs`.
 */

export const BASE = "/react-floating-windows/";
export const ORIGIN = "https://hazimalperata.github.io";

/** Text a page shows as code or runs as script can contain `href="..."` without being a link. */
function withoutCodeAndScripts(html) {
  return html.replace(/<(script|style|pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
}

/** Every `href` and `src` of a page, plus the site's own absolute addresses in `<meta content>`. */
export function extractReferences(html) {
  const text = withoutCodeAndScripts(html);
  const found = [];
  for (const match of text.matchAll(/\s(?:href|src)=(?:"([^"]*)"|'([^']*)')/gi)) {
    found.push(match[1] ?? match[2] ?? "");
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

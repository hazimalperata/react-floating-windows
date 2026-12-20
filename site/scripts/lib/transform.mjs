// Changing the text of a page: MDX escaping and link rewriting.
import { posix } from "node:path";
import { LEGACY, MARKER, SNIPPET, mapProse } from "./sections.mjs";

// Files that sit beside the docs and are shown on GitHub rather than on the site.
const REPOSITORY_FILES = new Set(["README.md", "CONTRIBUTING.md", "LICENSE"]);

// Inline code spans: a run of backticks, the code, the same run again.
const CODE_SPAN = /(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g;

/** Applies `change` to the parts of a prose line that are outside inline code. */
function mapOutsideCode(line, change) {
  let out = "";
  let last = 0;
  for (const span of line.matchAll(CODE_SPAN)) {
    out += change(line.slice(last, span.index)) + span[0];
    last = span.index + span[0].length;
  }
  return out + change(line.slice(last));
}

/**
 * Makes prose safe for MDX: `{` and `}` would start an expression and `<` a tag. Fenced blocks
 * and inline code are left alone. Anything the generator cannot place is an error, because MDX
 * would drop or mangle it without the author seeing it: a comment other than the three markers,
 * a code span that wraps onto the next line, a fence indented four spaces or more, an autolink
 * and a reference-style link definition.
 */
export function escapeForMdx(body) {
  return mapProse(body, (line) => {
    // Only prose counts: `<!--` inside a code span is code.
    const prose = line.replace(CODE_SPAN, "");
    if (prose.includes("<!--")) {
      const trimmed = line.trim();
      if (MARKER.test(trimmed) || SNIPPET.test(trimmed) || LEGACY.test(trimmed)) return line;
      throw new Error(`An HTML comment that is not a known marker: ${trimmed}`);
    }
    if (/^(?: {4,}|\t)\s*(?:`{3,}|~{3,})/.test(line)) {
      throw new Error(`A fence indented four spaces or more is not recognised: ${line.trim()}`);
    }
    if (prose.includes("`")) {
      throw new Error(
        `A code span that does not close on its line (wrapped spans are not supported): ${line.trim()}`,
      );
    }
    if (/<[a-z][a-z0-9+.-]*:[^\s>]*>/i.test(prose)) {
      throw new Error(`An autolink is not supported, write a link with text: ${line.trim()}`);
    }
    if (/^ {0,3}\[[^\]]+\]:\s/.test(line)) {
      throw new Error(
        `A reference-style link definition is not supported, write the link inline: ${line.trim()}`,
      );
    }
    return mapOutsideCode(line, (text) =>
      text.replace(/[{}]/g, (char) => `\\${char}`).replace(/</g, () => "&lt;"),
    );
  });
}

function mapTarget(target, ctx) {
  const { pageOf, base, repo, page, pageRoots, sourceDir = "" } = ctx;
  const blob = `https://github.com/${repo}/blob/main`;
  const docs = (where) => `${base}/docs/${where === "" ? "" : `${where}/`}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return target;
  if (target.startsWith("#")) {
    const anchor = target.slice(1);
    if (!pageOf.has(anchor)) {
      throw new Error(`The link ${target} matches no heading the pages know`);
    }
    const where = pageOf.get(anchor);
    if (where === null) return `${blob}/README.md#${anchor}`;
    const isRoot = pageRoots?.has(anchor) === true;
    if (where === page && !isRoot) return target;
    return isRoot ? docs(where) : `${docs(where)}#${anchor}`;
  }
  const hash = target.indexOf("#");
  const path = hash === -1 ? target : target.slice(0, hash);
  const fragment = hash === -1 ? "" : target.slice(hash);
  const resolved = posix.normalize(posix.join(sourceDir, path));
  if (resolved === "docs/MIGRATION.md") return docs(ctx.migrationSlug ?? "migrating");
  if (resolved === "README.md") return docs("");
  const known =
    resolved.startsWith("examples/") ||
    resolved.startsWith("docs/") ||
    REPOSITORY_FILES.has(resolved);
  if (!known)
    throw new Error(`The relative link ${target} fits no rule (it resolves to ${resolved})`);
  return `${blob}/${resolved}${fragment}`;
}

/**
 * Points links at where the target lives on the site. `ctx.pageOf` maps a heading anchor to the
 * slug of the page that holds it, or to null for a section the site leaves out. `ctx.page` is the
 * slug of the page the text ends up on, `ctx.pageRoots` the anchors of sections whose heading the
 * page does not repeat (the page's title stands for it), `ctx.sourceDir` the folder of the file
 * the text came from.
 */
export function rewriteLinks(body, ctx) {
  return mapProse(body, (line) => {
    // Code spans are blanked so that a `](` inside one is not read as a link; the blanks keep
    // every position, so the match offsets still fit the real line. A span that is itself the
    // text of a link stays, as in scripts/check-readme.mjs.
    const masked = line.replace(CODE_SPAN, (span, _ticks, offset) =>
      line[offset + span.length] === "(" ? span : " ".repeat(span.length),
    );
    let out = "";
    let last = 0;
    for (const match of masked.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const start = match.index + 2;
      out += line.slice(last, start) + mapTarget(match[1], ctx);
      last = start + match[1].length;
    }
    return out + line.slice(last);
  });
}

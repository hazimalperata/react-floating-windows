// Pure functions that turn the README and the migration guide into documentation pages. Only
// headings, fenced blocks, HTML comments and links are touched, so no Markdown parser is needed.
// The rules about markers and anchors mirror scripts/check-readme.mjs at the repository root.
import { posix } from "node:path";

const MARKER = /^<!--\s*example:\s*(\S+)\s*-->$/;
const SNIPPET = /^<!--\s*snippet\s*-->$/;
const LEGACY = /^<!--\s*legacy\s*-->$/;
const OPEN_FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
const MIGRATION_ANCHOR = "migrating-from-react-window-modals";
// Files that sit beside the docs and are shown on GitHub rather than on the site.
const REPOSITORY_FILES = new Set(["README.md", "CONTRIBUTING.md", "LICENSE"]);

const normalize = (text) => text.replace(/\r\n?/g, "\n");

/** The GitHub id of a heading, as scripts/check-readme.mjs computes it. */
function slug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
}

/** Walks the lines of a document, telling each callback whether it sits inside a fenced block. */
function walk(text, visit) {
  const lines = normalize(text).split("\n");
  let open = null;
  lines.forEach((line, index) => {
    if (open === null) {
      const fence = OPEN_FENCE.exec(line);
      if (fence === null) return visit(line, index, false);
      open = fence[1];
      return visit(line, index, true);
    }
    visit(line, index, true);
    if (new RegExp(`^\\s{0,3}${open[0]}{${open.length},}\\s*$`).test(line)) open = null;
  });
}

/** Every heading outside a fenced block, with the unique id GitHub gives it. */
function scan(text) {
  const headings = [];
  const seen = new Map();
  walk(text, (line, index, fenced) => {
    if (fenced) return;
    const match = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (match === null) return;
    const base = slug(match[2]);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    headings.push({
      level: match[1].length,
      text: match[2],
      anchor: count === 0 ? base : `${base}-${count}`,
      line: index,
    });
  });
  return headings;
}

function sectionsOf(markdown) {
  const lines = normalize(markdown).split("\n");
  const headings = scan(markdown);
  const sections = [];
  let current = null;
  headings.forEach((heading) => {
    if (heading.level === 1 && current === null) return;
    if (heading.level === 2) {
      current = { heading: heading.text, anchor: heading.anchor, start: heading.line, subs: [] };
      sections.push(current);
    } else if (current !== null) {
      current.subs.push(heading.anchor);
    }
  });
  return sections.map((section, index) => {
    const end = sections[index + 1]?.start ?? lines.length;
    return {
      heading: section.heading,
      anchor: section.anchor,
      body: lines
        .slice(section.start + 1, end)
        .join("\n")
        .trim(),
      subs: section.subs,
    };
  });
}

/** The second-level sections of a document. Text before the first one belongs to no section. */
export function splitSections(markdown) {
  return sectionsOf(markdown).map(({ heading, anchor, body }) => ({ heading, anchor, body }));
}

/** Applies `change` to every line outside a fenced block. */
function mapProse(text, change) {
  const out = [];
  walk(text, (line, index, fenced) => out.push(fenced ? line : change(line, index)));
  return out.join("\n");
}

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
 * and inline code are left alone. A comment other than the three markers is an error, because
 * MDX would not read it and the author would not see that it is dropped.
 */
export function escapeForMdx(body) {
  return mapProse(body, (line) => {
    const comment = line.indexOf("<!--");
    if (comment !== -1) {
      const trimmed = line.trim();
      if (MARKER.test(trimmed) || SNIPPET.test(trimmed) || LEGACY.test(trimmed)) return line;
      throw new Error(`An HTML comment that is not a known marker: ${trimmed}`);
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

/** Moves every heading below the second level up by one, so a page whose title is the h1 skips no level. */
function promoteHeadings(body) {
  return mapProse(body, (line) =>
    line.replace(/^(#{3,6})(\s)/, (_m, marks, space) => marks.slice(1) + space),
  );
}

/** Replaces each example marker and its fenced block with one `<Example />` line. */
function convertMarkers(text, { codeOnly, examples }) {
  const lines = normalize(text).split("\n");
  const out = [];
  let used = false;
  let fenced = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fenced !== null) {
      out.push(line);
      if (new RegExp(`^\\s{0,3}${fenced[0]}{${fenced.length},}\\s*$`).test(line)) fenced = null;
      continue;
    }
    const trimmed = line.trim();
    const example = MARKER.exec(trimmed);
    if (example === null && !SNIPPET.test(trimmed) && !LEGACY.test(trimmed)) {
      const fence = OPEN_FENCE.exec(line);
      if (fence !== null) fenced = fence[1];
      out.push(line);
      continue;
    }
    let next = i + 1;
    while (next < lines.length && lines[next].trim() === "") next++;
    const open = OPEN_FENCE.exec(lines[next] ?? "");
    if (open === null) throw new Error(`"${trimmed}" is not followed by a fenced block`);
    if (example === null) {
      // The block stays; only the marker goes, with the blank line after it.
      i = next - 1;
      continue;
    }
    const file = example[1].replace(/^examples\//, "");
    if (examples !== undefined && !examples.includes(file)) {
      throw new Error(`The example ${file} is not in examples/`);
    }
    let end = next + 1;
    while (
      end < lines.length &&
      !new RegExp(`^\\s{0,3}${open[1][0]}{${open[1].length},}\\s*$`).test(lines[end])
    ) {
      end++;
    }
    if (end >= lines.length) throw new Error(`The block after "${trimmed}" is never closed`);
    out.push(exampleLine(file, codeOnly));
    used = true;
    i = end;
  }
  return { text: out.join("\n"), used };
}

function exampleLine(file, codeOnly) {
  const component = file.endsWith(".tsx");
  return `<Example file="${file}"${codeOnly === true || !component ? " live={false}" : ""} />`;
}

/** Puts the live examples after the first paragraph of a page. */
function insertLive(text, files) {
  const lines = text.split("\n");
  let at = lines.findIndex((line) => line.trim() !== "" && !/^[#<`~]/.test(line));
  if (at === -1) throw new Error("A page with live examples needs a paragraph to follow");
  while (at < lines.length && lines[at].trim() !== "") at++;
  lines.splice(at, 0, ...files.flatMap((file) => ["", exampleLine(file, false)]));
  return lines.join("\n");
}

/**
 * Builds the page files. `map` is docs.map.mjs, `sources` holds `readme`, `migration` and
 * optionally `examples`, the file names in examples/.
 */
export function buildPages(map, sources) {
  const base = map.base ?? "/react-floating-windows";
  const repo = map.repo ?? "hazimalperata/react-floating-windows";
  const parsed = {
    readme: { sections: sectionsOf(sources.readme), dir: "", text: sources.readme },
    migration: { sections: sectionsOf(sources.migration), dir: "docs", text: sources.migration },
  };

  // Every section is on exactly one page or named as left out, so nothing in the README is
  // dropped by accident and nothing in the map points at nothing.
  const placed = { readme: new Set(), migration: new Set() };
  for (const page of map.pages) {
    for (const { source, heading } of page.sections) {
      if (heading === null) continue;
      if (!parsed[source].sections.some((section) => section.heading === heading)) {
        throw new Error(
          `Page "${page.slug}" names the ${source} section "${heading}", which the source lacks`,
        );
      }
      if (placed[source].has(heading)) {
        throw new Error(`The ${source} section "${heading}" is on more than one page`);
      }
      placed[source].add(heading);
    }
  }
  for (const heading of map.leftOut) {
    if (!parsed.readme.sections.some((section) => section.heading === heading)) {
      throw new Error(`leftOut names "${heading}", which the README lacks`);
    }
  }
  for (const section of parsed.readme.sections) {
    if (!placed.readme.has(section.heading) && !map.leftOut.includes(section.heading)) {
      throw new Error(`The README section "${section.heading}" is on no page and not left out`);
    }
  }

  const migrationPage = map.pages.find((page) =>
    page.sections.some((s) => s.source === "migration"),
  );
  const maps = { readme: new Map(), migration: new Map() };
  const roots = { readme: new Set(), migration: new Set() };
  for (const page of map.pages) {
    const own = page.sections.length === 1;
    for (const { source, heading } of page.sections) {
      if (heading === null) {
        // The whole guide: all its headings, the title included, live on this page.
        for (const heading of scan(parsed[source].text)) {
          maps[source].set(heading.anchor, page.slug);
          if (heading.level === 1) roots[source].add(heading.anchor);
        }
        continue;
      }
      const section = parsed[source].sections.find((entry) => entry.heading === heading);
      for (const anchor of [section.anchor, ...section.subs]) maps[source].set(anchor, page.slug);
      if (own) roots[source].add(section.anchor);
    }
  }
  for (const section of parsed.readme.sections) {
    if (!map.leftOut.includes(section.heading)) continue;
    const toMigration = section.anchor === MIGRATION_ANCHOR && migrationPage !== undefined;
    for (const anchor of [section.anchor, ...section.subs]) {
      maps.readme.set(anchor, toMigration ? migrationPage.slug : null);
    }
    if (toMigration) roots.readme.add(section.anchor);
  }

  return map.pages.map((page, order) => {
    const parts = page.sections.map(({ source, heading }) => {
      const { sections, dir, text } = parsed[source];
      const ctx = {
        pageOf: maps[source],
        pageRoots: roots[source],
        sourceDir: dir,
        page: page.slug,
        migrationSlug: migrationPage?.slug,
        base,
        repo,
      };
      let body;
      if (heading === null) {
        const title = scan(text).find((entry) => entry.level === 1);
        const lines = normalize(text).split("\n");
        body = lines
          .slice(title === undefined ? 0 : title.line + 1)
          .join("\n")
          .trim();
      } else {
        const section = sections.find((entry) => entry.heading === heading);
        body =
          page.sections.length === 1
            ? promoteHeadings(section.body)
            : `## ${section.heading}\n\n${section.body}`;
      }
      return rewriteLinks(escapeForMdx(body), ctx);
    });
    const converted = convertMarkers(parts.join("\n\n"), {
      codeOnly: page.codeOnly,
      examples: sources.examples,
    });
    let body = converted.text;
    if (page.live !== undefined && page.live.length > 0) body = insertLive(body, page.live);
    const importLine =
      converted.used || (page.live?.length ?? 0) > 0
        ? 'import Example from "../../components/Example.astro";\n\n'
        : "";
    const front = [
      "---",
      `title: ${JSON.stringify(page.title)}`,
      `description: ${JSON.stringify(page.description)}`,
      `order: ${order}`,
      `slug: ${JSON.stringify(page.slug)}`,
      "---",
    ].join("\n");
    return {
      file: `${page.slug === "" ? "index" : page.slug}.mdx`,
      content: `${front}\n\n${importLine}${body}\n`,
    };
  });
}

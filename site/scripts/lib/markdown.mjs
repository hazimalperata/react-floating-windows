// Pure functions that turn the README and the migration guide into documentation pages. Only
// headings, fenced blocks, HTML comments and links are touched, so no Markdown parser is needed.
// The rules about markers and anchors mirror scripts/check-readme.mjs at the repository root.
import {
  LEGACY,
  MARKER,
  OPEN_FENCE,
  SNIPPET,
  mapProse,
  normalize,
  scan,
  sectionsOf,
  walk,
} from "./sections.mjs";
import { escapeForMdx, rewriteLinks } from "./transform.mjs";

export { splitSections } from "./sections.mjs";
export { escapeForMdx, rewriteLinks } from "./transform.mjs";

const MIGRATION_ANCHOR = "migrating-from-react-window-modals";

/** Moves every heading below the second level up by one, so a page whose title is the h1 skips no level. */
function promoteHeadings(body) {
  return mapProse(body, (line) =>
    line.replace(/^(#{3,6})(\s)/, (_m, marks, space) => marks.slice(1) + space),
  );
}

/**
 * Replaces each example marker and its fenced block with one `<Example />` line, or with what
 * `inline(file)` returns when the caller wants the text itself.
 */
function convertMarkers(text, { codeOnly, examples, inline }) {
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
    out.push(inline === undefined ? exampleLine(file, codeOnly) : inline(file));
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
function insertLive(text, files, render = (file) => exampleLine(file, false)) {
  const lines = text.split("\n");
  // The first line of prose: not inside a fence, and not a heading, a marker or a component.
  let at = -1;
  walk(text, (line, index, fenced) => {
    if (at !== -1 || fenced) return;
    const trimmed = line.trim();
    if (trimmed === "" || /^#{1,6}\s/.test(trimmed) || trimmed.startsWith("<!--")) return;
    if (/^<Example\s/.test(trimmed)) return;
    at = index;
  });
  if (at === -1) throw new Error("A page with live examples needs a paragraph to follow");
  while (at < lines.length && lines[at].trim() !== "") at++;
  lines.splice(at, 0, ...files.flatMap((file) => ["", render(file)]));
  return lines.join("\n");
}

/**
 * The text of the pages before examples are dealt with: sections picked, headings moved, links
 * pointed at the site. `escape` is true for MDX, which must not read `{` or `<` as code.
 */
function composePages(map, sources, escape) {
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

  // GitHub numbers a repeated heading (example, example-1), but a page gives its own headings
  // ids of its own, so a link to the repeat would land nowhere. Say so instead of linking wrongly.
  for (const source of ["readme", "migration"]) {
    const repeat = scan(parsed[source].text).find((entry) => entry.duplicate);
    if (repeat !== undefined) {
      throw new Error(`The ${source} has two headings called "${repeat.text}": make them differ`);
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
      try {
        return rewriteLinks(escape ? escapeForMdx(body) : body, ctx);
      } catch (error) {
        // The person who sees this edits the README, so say where in it.
        const where = heading === null ? "the whole guide" : `the section "${heading}"`;
        throw new Error(`Page "${page.slug}", ${where}: ${error.message}`, { cause: error });
      }
    });
    return { page, order, text: parts.join("\n\n"), base };
  });
}

/**
 * Builds the page files. `map` is docs.map.mjs, `sources` holds `readme`, `migration` and
 * optionally `examples`, the file names in examples/.
 */
export function buildPages(map, sources) {
  return composePages(map, sources, true).map(({ page, order, text }) => {
    const converted = convertMarkers(text, { codeOnly: page.codeOnly, examples: sources.examples });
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

/** A fenced block holding a file, as a reader of plain Markdown would meet it. */
function fenced(file, source) {
  const lang = file.endsWith(".tsx") ? "tsx" : file.endsWith(".css") ? "css" : "ts";
  const body = source.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  // A fence longer than any run of backticks inside the file keeps the block closed.
  const longest = Math.max(2, ...(body.match(/`+/g) ?? []).map((run) => run.length));
  const mark = "`".repeat(longest + 1);
  return `${mark}${lang}\n${body}\n${mark}`;
}

/**
 * The same pages as plain Markdown: no imports and no components, each example marker replaced by
 * the example file's source. `sources.exampleFiles` maps a file name in examples/ to its text.
 * With `origin` (such as "https://example.github.io") the links to other pages are absolute.
 */
export function buildMarkdown(map, sources, { origin = "" } = {}) {
  const files = sources.exampleFiles ?? {};
  const inline = (file) => {
    if (!(file in files)) throw new Error(`The example ${file} is not in examples/`);
    return fenced(file, files[file]);
  };
  return composePages(map, sources, false).map(({ page, text, base }) => {
    let body = convertMarkers(text, { codeOnly: page.codeOnly, inline }).text;
    if (page.live !== undefined && page.live.length > 0) {
      body = insertLive(body, page.live, inline);
    }
    if (origin !== "") {
      body = mapProse(body, (line) => line.split(`](${base}/`).join(`](${origin}${base}/`));
    }
    return { slug: page.slug, title: page.title, description: page.description, markdown: body };
  });
}

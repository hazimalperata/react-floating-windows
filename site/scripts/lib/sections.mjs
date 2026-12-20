// Reading a Markdown document: fenced blocks, headings with their GitHub ids, and sections. Only
// headings, fenced blocks, HTML comments and links are touched, so no Markdown parser is needed.
// The rules about markers and anchors mirror scripts/check-readme.mjs at the repository root.
export const MARKER = /^<!--\s*example:\s*(\S+)\s*-->$/;
export const SNIPPET = /^<!--\s*snippet\s*-->$/;
export const LEGACY = /^<!--\s*legacy\s*-->$/;
export const OPEN_FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/;

export const normalize = (text) => text.replace(/\r\n?/g, "\n");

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
export function walk(text, visit) {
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
export function scan(text) {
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
      duplicate: count > 0,
      line: index,
    });
  });
  return headings;
}

export function sectionsOf(markdown) {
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
export function mapProse(text, change) {
  const out = [];
  walk(text, (line, index, fenced) => out.push(fenced ? line : change(line, index)));
  return out.join("\n");
}

// Keeps the documentation honest. In README.md and docs/MIGRATION.md:
//   - a fenced block preceded by `<!-- example: <path> -->` must be equal to that file (line
//     endings normalized, one trailing newline ignored). A fenced block with no language fails
//     (give it one), and so does a block of any language except the plain ones in NON_CODE (sh,
//     shell, bash, text): everything else counts as code, so it needs that line too, unless the
//     line before it is `<!-- snippet -->`: a deliberate exception for a few words of code that
//     cannot be a file. Keep those to a minimum. Indented code blocks are NOT detected: inside a
//     list, a paragraph indented under an item looks the same, and telling them apart needs a
//     Markdown parser. Write code as a fenced block. In docs/MIGRATION.md only, `<!-- legacy -->` marks code of
//     the old package, shown and never run; such a block must import from react-window-modals and
//     must not mention react-floating-windows, so that new code cannot hide behind the marker;
//   - every relative link and every example path points to a file that exists, and every
//     `#anchor` to a heading of the same file.
// In README.md only:
//   - every part written as `WindowManager.X` or `Window.X` exists in the parts file of that
//     namespace, and every part those files export is written somewhere;
//   - every hook the entry exports (a name that starts with `use`) is mentioned. A list of
//     parts or hooks that comes out empty is an error, not a pass.
// Node standard library only. Prints every problem, then exits non-zero if there was one.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Fenced blocks of these languages are shell commands and plain output, not code to run or
// type-check. A block of any other language, or of none, is code: it must be an example file or a
// marked snippet.
const NON_CODE = new Set(["sh", "shell", "bash", "text"]);
const MARKER = /^<!--\s*example:\s*(\S+)\s*-->$/;
const SNIPPET = /^<!--\s*snippet\s*-->$/;
const LEGACY = /^<!--\s*legacy\s*-->$/;
// What a legacy block must contain: the old package's name, as an import.
const LEGACY_IMPORT = /\bfrom\s+["']react-window-modals["']/;
// New-API code does not belong beside the old import.
const NEW_NAME = /react-floating-windows/;

const problems = [];

const posix = (path) => path.split("\\").join("/");
const normalize = (text) => text.replace(/\r\n?/g, "\n");
const read = (path) => normalize(readFileSync(path, "utf8"));
const shorten = (text) => (text.length > 70 ? `${text.slice(0, 67)}...` : text);

/** Splits a document into its fenced blocks and the lines outside them. */
function parse(text, file) {
  const lines = text.split("\n");
  const blocks = [];
  const prose = [];
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (open === null) {
      const fence = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
      if (fence === null) {
        prose.push({ line: i + 1, text: line });
        continue;
      }
      open = { marks: fence[1], language: fence[2], start: i + 1, body: [] };
    } else if (
      new RegExp(`^\\s{0,3}${open.marks[0]}{${open.marks.length},}\\s*$`).test(line ?? "")
    ) {
      blocks.push({ ...open, end: i + 1 });
      open = null;
    } else {
      open.body.push(line);
    }
  }
  if (open !== null) {
    problems.push({ file, line: open.start, message: "a code block is never closed" });
  }
  return { lines, blocks, prose };
}

/** The GitHub id of a heading, for `#anchor` links. */
function slug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
}

function checkDocument(file, { checkNames, allowLegacy = false }) {
  const path = join(root, file);
  const text = read(path);
  const { lines, blocks, prose } = parse(text, file);
  const fail = (line, message) => problems.push({ file, line, message });

  // Example blocks.
  const inBlock = new Set();
  for (const block of blocks) for (let n = block.start; n <= block.end; n++) inBlock.add(n);

  const markerBefore = (startLine) => {
    for (let n = startLine - 2; n >= 0; n--) {
      const line = lines[n].trim();
      if (line === "") continue;
      if (SNIPPET.test(line)) return { snippet: true, line: n + 1 };
      if (LEGACY.test(line)) return { legacy: true, line: n + 1 };
      const match = MARKER.exec(line);
      return match === null ? null : { path: match[1], line: n + 1 };
    }
    return null;
  };

  const used = new Set();
  for (const block of blocks) {
    const language = block.language.toLowerCase();
    const marker = markerBefore(block.start);
    if (language === "") {
      fail(
        block.start,
        "this fenced block has no language: give the block a language (sh for commands)",
      );
      continue;
    }
    if (marker === null) {
      if (!NON_CODE.has(language)) {
        fail(
          block.start,
          `the ${language} block has no "<!-- example: <path> -->" line before it. Code in the documentation is a tested file from examples/ (or, as a rare exception, follows "<!-- snippet -->"). A language that is not plain shell or text counts as code.`,
        );
      }
      continue;
    }
    used.add(marker.line);
    if (marker.snippet === true) continue;
    if (marker.legacy === true) {
      if (!allowLegacy) {
        fail(marker.line, "a legacy block is allowed in docs/MIGRATION.md only");
      } else if (NEW_NAME.test(block.body.join("\n"))) {
        fail(
          block.start,
          'a legacy block must not mention "react-floating-windows": new code belongs in a tested file from examples/',
        );
      } else if (!LEGACY_IMPORT.test(block.body.join("\n"))) {
        fail(
          block.start,
          'a legacy block must import from "react-window-modals": code that does not is new code, and belongs in a tested file from examples/',
        );
      }
      continue;
    }
    const exampleFile = join(root, marker.path);
    if (!existsSync(exampleFile)) {
      fail(marker.line, `the example file ${marker.path} does not exist`);
      continue;
    }
    const expected = read(exampleFile).replace(/\n$/, "").split("\n");
    const found = block.body;
    const count = Math.max(expected.length, found.length);
    for (let n = 0; n < count; n++) {
      if (expected[n] === found[n]) continue;
      fail(
        block.start,
        `the ${language} block after "<!-- example: ${marker.path} -->" is not equal to ${marker.path}. ` +
          `First difference at line ${n + 1} of the block: the file has ` +
          `${expected[n] === undefined ? "no such line" : JSON.stringify(shorten(expected[n]))}, ` +
          `the document has ${found[n] === undefined ? "no such line" : JSON.stringify(shorten(found[n]))}`,
      );
      break;
    }
  }
  // A marker that no block follows would silently check nothing.
  lines.forEach((line, n) => {
    if (inBlock.has(n + 1)) return;
    const text = line.trim();
    if (!MARKER.test(text) && !SNIPPET.test(text) && !LEGACY.test(text)) return;
    if (used.has(n + 1)) return;
    fail(n + 1, `"${text}" is not followed by a block of code`);
  });

  // Links and anchors, outside code blocks.
  const anchors = new Set();
  const seen = new Map();
  for (const { text: line } of prose) {
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading === null) continue;
    const base = slug(heading[1]);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  for (const { line, text: content } of prose) {
    const withoutCode = content.replace(/`[^`]*`(?!\()/g, (span) => " ".repeat(span.length));
    for (const match of withoutCode.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      if (target.startsWith("#")) {
        if (!anchors.has(target.slice(1))) fail(line, `the link ${target} matches no heading`);
        continue;
      }
      const [pathPart] = target.split("#");
      const linked = posix(relative(root, resolve(dirname(path), decodeURIComponent(pathPart))));
      if (existsSync(join(root, linked))) continue;
      fail(line, `the link ${target} points to ${linked}, which does not exist`);
    }
  }

  if (!checkNames) return;

  // Parts and hooks.
  const partNames = (namespace, sourceFile) => {
    const source = read(join(root, sourceFile));
    const names = new Set();
    for (const exported of source.matchAll(/^export \{([^}]*)\}/gm)) {
      for (const item of exported[1].split(",")) {
        const name = item
          .trim()
          .split(/\s+as\s+/)
          .pop();
        if (name) names.add(name);
      }
    }
    return { namespace, names };
  };
  const namespaces = [
    partNames("WindowManager", "src/react/manager/parts.ts"),
    partNames("Window", "src/react/window/parts.ts"),
  ];
  for (const { namespace, names } of namespaces) {
    if (names.size === 0) fail(1, `no parts were found for ${namespace}: the check cannot run`);
  }
  const written = new Set();
  for (const { line, text: content } of [...prose, ...blocks.flatMap(inBlockLines)]) {
    for (const match of content.matchAll(/\b(WindowManager|Window)\.([A-Z][A-Za-z]*)\b/g)) {
      const known = namespaces.find((entry) => entry.namespace === match[1]);
      written.add(`${match[1]}.${match[2]}`);
      if (!known?.names.has(match[2])) {
        fail(line, `${match[0]} is not a part: it is not exported from the ${match[1]} namespace`);
      }
    }
  }
  for (const { namespace, names } of namespaces) {
    for (const name of names) {
      if (!written.has(`${namespace}.${name}`)) {
        fail(1, `the part ${namespace}.${name} exists and the document never mentions it`);
      }
    }
  }

  const entry = read(join(root, "src/index.ts"));
  const hooks = new Set();
  for (const exported of entry.matchAll(/^export \{([^}]*)\}/gm)) {
    for (const item of exported[1].split(",")) {
      const name = item
        .trim()
        .split(/\s+as\s+/)
        .pop();
      if (name?.startsWith("use")) hooks.add(name);
    }
  }
  if (hooks.size === 0) fail(1, "no hooks were found in src/index.ts: the check cannot run");
  for (const hook of hooks) {
    if (!new RegExp(`\\b${hook}\\b`).test(text)) {
      fail(1, `the hook ${hook} is exported and the document never mentions it`);
    }
  }
}

function inBlockLines(block) {
  return block.body.map((text, n) => ({ line: block.start + 1 + n, text }));
}

checkDocument("README.md", { checkNames: true });
checkDocument("docs/MIGRATION.md", { checkNames: false, allowLegacy: true });

if (problems.length > 0) {
  for (const { file, line, message } of problems) {
    console.error(`${file ?? "?"}:${line}: ${message}`);
  }
  console.error(`\ncheck-readme: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  process.exit(1);
}
console.log("check-readme: the documentation matches the examples, the links and the exports");

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPages, escapeForMdx, rewriteLinks, splitSections } from "./markdown.mjs";

const base = "/react-floating-windows";
const repo = "hazimalperata/react-floating-windows";
const blob = `https://github.com/${repo}/blob/main`;

const readme = [
  "<!-- banner -->",
  "",
  "# title",
  "",
  "Intro that belongs to no page.",
  "",
  "## Install",
  "",
  "Run it.",
  "",
  "## Styling",
  "",
  "First paragraph.",
  "",
  "### Data attributes",
  "",
  "<!-- example: examples/basic.tsx -->",
  "",
  "```tsx",
  "const a = 1;",
  "```",
  "",
  "## Contributing",
  "",
  "Welcome.",
  "",
].join("\n");

const migration =
  "# Migrating\n\nIntro.\n\n## What changed\n\n<!-- legacy -->\n\n```js\nold();\n```\n";

const map = {
  pages: [
    {
      slug: "",
      title: "Getting started",
      description: "d",
      sections: [{ source: "readme", heading: "Install" }],
    },
    {
      slug: "styling",
      title: "Styling",
      description: "d",
      sections: [{ source: "readme", heading: "Styling" }],
    },
    {
      slug: "migrating",
      title: "Migrating",
      description: "d",
      sections: [{ source: "migration", heading: null }],
      codeOnly: true,
    },
  ],
  leftOut: ["Contributing"],
};

test("splitSections gives the same sections for LF and CRLF input", () => {
  const lf = splitSections(readme);
  const crlf = splitSections(readme.replace(/\n/g, "\r\n"));
  assert.deepEqual(crlf, lf);
  assert.deepEqual(
    lf.map((section) => [section.heading, section.anchor]),
    [
      ["Install", "install"],
      ["Styling", "styling"],
      ["Contributing", "contributing"],
    ],
  );
});

test("splitSections ignores the text before the first second-level heading", () => {
  const sections = splitSections(readme);
  assert.ok(sections.every((section) => !section.body.includes("Intro that belongs")));
  assert.equal(buildPages(map, { readme, migration }).length, 3);
});

test("splitSections does not take a heading inside a fenced block", () => {
  const text = "## One\n\n```sh\n## not a heading\n```\n\n## Two\n";
  assert.deepEqual(
    splitSections(text).map((section) => section.heading),
    ["One", "Two"],
  );
});

test("buildPages throws, naming the section, when no page and no leftOut list it", () => {
  const partial = { ...map, leftOut: [] };
  assert.throws(() => buildPages(partial, { readme, migration }), /Contributing/);
});

test("buildPages throws, naming the heading, when the map names one the source lacks", () => {
  const broken = structuredClone(map);
  broken.pages[0].sections.push({ source: "readme", heading: "Nonexistent part" });
  assert.throws(() => buildPages(broken, { readme, migration }), /Nonexistent part/);
});

const ctx = {
  pageOf: new Map([
    ["styling", "styling"],
    ["data-attributes", "styling"],
    ["install", ""],
    ["migrating-from-react-window-modals", "migrating"],
    ["contributing", null],
  ]),
  pageRoots: new Set(["styling", "install", "migrating-from-react-window-modals"]),
  base,
  repo,
};

test("rewriteLinks points a heading link at the page that holds it", () => {
  assert.equal(
    rewriteLinks("see [x](#styling)", { ...ctx, page: "" }),
    `see [x](${base}/docs/styling/)`,
  );
  assert.equal(rewriteLinks("[x](#install)", { ...ctx, page: "styling" }), `[x](${base}/docs/)`);
});

test("rewriteLinks keeps a link to the same page as a bare anchor", () => {
  assert.equal(
    rewriteLinks("[x](#data-attributes)", { ...ctx, page: "styling" }),
    "[x](#data-attributes)",
  );
});

test("rewriteLinks adds the anchor for a third-level heading", () => {
  assert.equal(
    rewriteLinks("[x](#data-attributes)", { ...ctx, page: "" }),
    `[x](${base}/docs/styling/#data-attributes)`,
  );
});

test("rewriteLinks maps the migration guide, examples and other files", () => {
  assert.equal(rewriteLinks("[x](docs/MIGRATION.md)", ctx), `[x](${base}/docs/migrating/)`);
  assert.equal(rewriteLinks("[x](examples/basic.tsx)", ctx), `[x](${blob}/examples/basic.tsx)`);
  assert.equal(rewriteLinks("[x](docs/ARCHITECTURE.md)", ctx), `[x](${blob}/docs/ARCHITECTURE.md)`);
  assert.equal(
    rewriteLinks("[x](../examples/basic.tsx)", { ...ctx, sourceDir: "docs" }),
    `[x](${blob}/examples/basic.tsx)`,
  );
});

test("rewriteLinks leaves an absolute link alone", () => {
  assert.equal(rewriteLinks("[x](https://example.com/a)", ctx), "[x](https://example.com/a)");
});

test("rewriteLinks throws, naming the link, when no rule fits", () => {
  assert.throws(() => rewriteLinks("[x](#no-such-heading)", ctx), /#no-such-heading/);
  assert.throws(() => rewriteLinks("[x](../outside.md)", ctx), /\.\.\/outside\.md/);
});

test("rewriteLinks sends a left-out section to the README on GitHub, except the migration one", () => {
  assert.equal(rewriteLinks("[x](#contributing)", ctx), `[x](${blob}/README.md#contributing)`);
  assert.equal(
    rewriteLinks("[x](#migrating-from-react-window-modals)", ctx),
    `[x](${base}/docs/migrating/)`,
  );
});

test("rewriteLinks does not touch links in code", () => {
  const text = "`[x](#nope)`\n\n```md\n[y](#nope)\n```";
  assert.equal(rewriteLinks(text, ctx), text);
});

test("escapeForMdx escapes braces and angle brackets in prose", () => {
  const out = escapeForMdx("Use {a} and <b> here.");
  assert.ok(!/[^\\]\{|<b>/.test(out));
  assert.match(out, /\\\{a\\\}/);
  assert.match(out, /&lt;b>/);
});

test("escapeForMdx leaves fenced blocks and inline code untouched", () => {
  const text = "Say `{x} <y>` now.\n\n```jsx\nconst a = <A b={1} />;\n```\n";
  assert.equal(escapeForMdx(text), text);
});

test("escapeForMdx keeps the three known markers and rejects any other comment", () => {
  const known = "<!-- example: examples/basic.tsx -->\n<!-- snippet -->\n<!-- legacy -->\n";
  assert.equal(escapeForMdx(known), known);
  assert.throws(() => escapeForMdx("text\n<!-- todo -->\n"), /todo/);
});

test("buildPages turns a marker and its block into one Example line", () => {
  const pages = buildPages(map, { readme, migration });
  const styling = pages.find((page) => page.file === "styling.mdx");
  assert.ok(styling);
  assert.match(styling.content, /^<Example file="basic.tsx" \/>$/m);
  assert.ok(!styling.content.includes("const a = 1"));
  assert.ok(!styling.content.includes("<!--"));
  assert.match(styling.content, /import Example from "\.\.\/\.\.\/components\/Example\.astro";/);
  assert.match(styling.content, /^title: "Styling"$/m);
  assert.match(styling.content, /^order: 1$/m);
  assert.match(styling.content, /^slug: "styling"$/m);
  assert.ok(!/^# /m.test(styling.content.split("---")[2] ?? ""));
});

test("buildPages names the index page index.mdx", () => {
  const pages = buildPages(map, { readme, migration });
  assert.deepEqual(
    pages.map((page) => page.file),
    ["index.mdx", "styling.mdx", "migrating.mdx"],
  );
});

test("buildPages marks examples that are not components, and every example on a codeOnly page", () => {
  const text = (file) =>
    `## Styling\n\n<!-- example: examples/${file} -->\n\n\`\`\`ts\nx\n\`\`\`\n\n## Contributing\n`;
  const one = (file, codeOnly) =>
    buildPages(
      {
        pages: [
          {
            slug: "styling",
            title: "S",
            description: "d",
            sections: [{ source: "readme", heading: "Styling" }],
            codeOnly,
          },
        ],
        leftOut: ["Contributing"],
      },
      { readme: text(file), migration },
    )[0].content;
  assert.match(one("styled.css"), /<Example file="styled.css" live=\{false\} \/>/);
  assert.match(one("core.ts"), /<Example file="core.ts" live=\{false\} \/>/);
  assert.match(one("basic.tsx"), /<Example file="basic.tsx" \/>/);
  assert.match(one("basic.tsx", true), /<Example file="basic.tsx" live=\{false\} \/>/);
});

test("buildPages shows the live examples after the first paragraph and drops snippet markers", () => {
  const source =
    "## Styling\n\nFirst paragraph\nsecond line.\n\nSecond.\n\n<!-- snippet -->\n\n```jsx\n<A />\n```\n\n## Contributing\n";
  const page = buildPages(
    {
      pages: [
        {
          slug: "styling",
          title: "S",
          description: "d",
          sections: [{ source: "readme", heading: "Styling" }],
          live: ["styled.tsx"],
        },
      ],
      leftOut: ["Contributing"],
    },
    { readme: source, migration },
  )[0].content;
  const body = page.split("---\n")[2];
  assert.ok(body.indexOf("second line.") < body.indexOf('<Example file="styled.tsx" />'));
  assert.ok(body.indexOf('<Example file="styled.tsx" />') < body.indexOf("Second."));
  assert.ok(!body.includes("snippet"));
  assert.ok(body.includes("<A />"));
});

test("buildPages takes the migration guide whole, below its title, keeping its headings", () => {
  const page = buildPages(map, { readme, migration }).find((p) => p.file === "migrating.mdx");
  assert.ok(page);
  assert.ok(page.content.includes("## What changed"));
  assert.ok(!page.content.includes("# Migrating\n"));
  assert.ok(page.content.includes("old();"));
});

test("buildPages rejects an example file that examples/ does not hold", () => {
  assert.throws(() => buildPages(map, { readme, migration, examples: ["core.ts"] }), /basic\.tsx/);
});

const deep = [
  "## One",
  "",
  "Text.",
  "",
  "### Sub",
  "",
  "#### Subsub",
  "",
  "```sh",
  "### not a heading",
  "```",
  "",
  "## Two",
  "",
  "More.",
  "",
].join("\n");

const deepMap = (sections) => ({
  pages: [{ slug: "p", title: "P", description: "d", sections }],
  leftOut: sections.length === 1 ? ["Two"] : [],
});

test("buildPages promotes the headings of a single-section page by one level", () => {
  const { content } = buildPages(deepMap([{ source: "readme", heading: "One" }]), {
    readme: deep,
    migration,
  })[0];
  assert.match(content, /^## Sub$/m);
  assert.match(content, /^### Subsub$/m);
  assert.match(content, /^### not a heading$/m);
  assert.ok(!/^#### /m.test(content));
});

test("buildPages keeps the levels on a page of several sections", () => {
  const { content } = buildPages(
    deepMap([
      { source: "readme", heading: "One" },
      { source: "readme", heading: "Two" },
    ]),
    { readme: deep, migration },
  )[0];
  assert.match(content, /^## One$/m);
  assert.match(content, /^### Sub$/m);
  assert.match(content, /^#### Subsub$/m);
});

test("buildPages throws when leftOut names a heading the README does not have", () => {
  const broken = { ...map, leftOut: ["Contributing", "Not in the README"] };
  assert.throws(() => buildPages(broken, { readme, migration }), /Not in the README/);
});

// One page holding one section whose body is `body`.
function pageOf(body, extra = {}) {
  return buildPages(
    {
      pages: [
        {
          slug: "styling",
          title: "S",
          description: "d",
          sections: [{ source: "readme", heading: "Styling" }],
          ...extra,
        },
      ],
      leftOut: [],
    },
    { readme: `## Styling\n\n${body}\n`, migration },
  );
}

test("escapeForMdx throws on a code span that wraps onto the next line", () => {
  assert.throws(() => escapeForMdx("Use `Window.\nRoot` here."), /does not close/);
  assert.doesNotThrow(() => escapeForMdx("Use `a` and ``b`c`` here."));
});

test("escapeForMdx throws on a fence indented four spaces or more", () => {
  assert.throws(() => escapeForMdx("- item\n\n    ```ts\n    const a = {};\n    ```"), /indented/);
  assert.doesNotThrow(() => escapeForMdx("   ```ts\n   const a = {};\n   ```"));
});

test("escapeForMdx lets an HTML comment marker inside inline code through", () => {
  assert.equal(
    escapeForMdx("Write `<!-- snippet -->` before it."),
    "Write `<!-- snippet -->` before it.",
  );
  assert.throws(() => escapeForMdx("<!-- note -->"), /not a known marker/);
});

test("escapeForMdx throws on an autolink and on a reference-style link definition", () => {
  assert.throws(() => escapeForMdx("See <https://example.com> now."), /autolink/);
  assert.throws(() => escapeForMdx("[label]: https://example.com"), /reference-style/);
  assert.doesNotThrow(() => escapeForMdx("See `<https://example.com>` now."));
});

test("a link error names the page and the section", () => {
  assert.throws(
    () => pageOf("See [it](#no-such-heading)."),
    /Page "styling", the section "Styling": .*no-such-heading/,
  );
});

test("buildPages throws on two headings with the same text", () => {
  assert.throws(
    () =>
      buildPages(
        {
          pages: [
            {
              slug: "a",
              title: "A",
              description: "d",
              sections: [{ source: "readme", heading: "One" }],
            },
          ],
          leftOut: ["Two"],
        },
        { readme: "## One\n\n### Example\n\nx\n\n## Two\n\n### Example\n\ny\n", migration },
      ),
    /two headings called "Example"/,
  );
});

test("insertLive skips a fence, a marker and a component, and treats a leading code span as prose", () => {
  const body = pageOf(
    "<!-- snippet -->\n\n```jsx\n<A />\n```\n\n`Window.Root` is the first prose.\n\nSecond.",
    { live: ["styled.tsx"] },
  )[0].content;
  assert.ok(
    body.indexOf("first prose.") < body.indexOf('<Example file="styled.tsx" />') &&
      body.indexOf('<Example file="styled.tsx" />') < body.indexOf("Second."),
  );
});

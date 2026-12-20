import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMarkdown } from "./markdown.mjs";

const origin = "https://example.github.io";
const base = "/react-floating-windows";

const readme = [
  "# title",
  "",
  "## Install",
  "",
  "Run it, then read [Styling](#styling).",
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
  "<!-- snippet -->",
  "",
  "```tsx",
  "<Window.Root>{x}</Window.Root>",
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
      description: "Start here.",
      sections: [{ source: "readme", heading: "Install" }],
    },
    {
      slug: "styling",
      title: "Styling",
      description: "Look.",
      sections: [{ source: "readme", heading: "Styling" }],
      live: ["styled.tsx"],
    },
    {
      slug: "migrating",
      title: "Migrating",
      description: "Old.",
      sections: [{ source: "migration", heading: null }],
      codeOnly: true,
    },
  ],
  leftOut: ["Contributing"],
};

const exampleFiles = {
  "basic.tsx": "export const basic = 1;\n",
  "styled.tsx": "export const styled = 2;\n",
};

const pages = () => buildMarkdown(map, { readme, migration, exampleFiles }, { origin });

test("buildMarkdown returns each page's slug, title and description in map order", () => {
  assert.deepEqual(
    pages().map(({ slug, title, description }) => [slug, title, description]),
    [
      ["", "Getting started", "Start here."],
      ["styling", "Styling", "Look."],
      ["migrating", "Migrating", "Old."],
    ],
  );
});

test("buildMarkdown replaces an example marker and its block with the file's source", () => {
  const { markdown } = pages()[1];
  assert.ok(markdown.includes("```tsx\nexport const basic = 1;\n```"));
  assert.ok(!markdown.includes("const a = 1"));
  assert.ok(!markdown.includes("<!--"));
  assert.ok(!/<Example|import Example/.test(markdown));
});

test("buildMarkdown puts a live example's source after the page's first paragraph", () => {
  const { markdown } = pages()[1];
  assert.ok(markdown.indexOf("First paragraph.") < markdown.indexOf("export const styled = 2;"));
});

test("buildMarkdown leaves code and braces untouched, as plain Markdown needs no escaping", () => {
  assert.ok(pages()[1].markdown.includes("<Window.Root>{x}</Window.Root>"));
});

test("buildMarkdown promotes the headings of a single-section page like the MDX pages do", () => {
  assert.ok(pages()[1].markdown.includes("\n## Data attributes\n"));
});

test("buildMarkdown makes links to other pages absolute, and keeps the rest", () => {
  const { markdown } = pages()[0];
  assert.ok(markdown.includes(`[Styling](${origin}${base}/docs/styling/)`));
  const relative = buildMarkdown(map, { readme, migration, exampleFiles })[0].markdown;
  assert.ok(relative.includes(`[Styling](${base}/docs/styling/)`));
});

test("buildMarkdown fences with more backticks than the file contains", () => {
  const files = { ...exampleFiles, "basic.tsx": "const s = `a`;\n```\nend\n" };
  const { markdown } = buildMarkdown(map, { readme, migration, exampleFiles: files })[1];
  assert.ok(markdown.includes("````tsx\nconst s = `a`;\n```\nend\n````"));
});

test("buildMarkdown throws, naming the file, for an example it was not given", () => {
  assert.throws(
    () => buildMarkdown(map, { readme, migration, exampleFiles: { "styled.tsx": "x" } }),
    /basic\.tsx/,
  );
});

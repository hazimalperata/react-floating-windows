// The documentation as plain Markdown, for the text files meant for language models. It reads the
// same sources and the same page map as the generator that writes the pages, so the two cannot
// disagree; it never looks at the built HTML.
import map from "../../docs.map.mjs";
import { buildMarkdown } from "../../scripts/lib/markdown.mjs";
import readme from "../../../README.md?raw";
import migration from "../../../docs/MIGRATION.md?raw";

const exampleFiles = import.meta.glob<string>("../../../examples/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

export type DocsPage = { slug: string; title: string; description: string; markdown: string };

/**
 * Each documentation page as Markdown, in navigation order: no imports and no components, every
 * example marker replaced by a fenced block with that example file's source. With `site`, links to
 * other pages are absolute.
 */
export function docsAsMarkdown(site?: URL | string): DocsPage[] {
  const files: Record<string, string> = {};
  for (const [path, source] of Object.entries(exampleFiles)) {
    files[path.slice(path.lastIndexOf("/") + 1)] = source;
  }
  const origin = site === undefined ? "" : new URL(site).origin;
  return buildMarkdown(map, { readme, migration, exampleFiles: files }, { origin });
}

/** The address of a documentation page, absolute under `site`. */
export function docsAddress(slug: string, site: URL | string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return new URL(`${base}/docs/${slug === "" ? "" : `${slug}/`}`, site).href;
}

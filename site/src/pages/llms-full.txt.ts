import type { APIRoute } from "astro";
import { docsAddress, docsAsMarkdown } from "../lib/docs-text";

// Every documentation page as Markdown in one file, each under its own first-level heading and
// address. The pages' own headings start at the second level, so the outline holds.
export const GET: APIRoute = ({ site }) => {
  if (site === undefined) throw new Error("The site address is not set");
  const pages = docsAsMarkdown(site);
  const parts = pages.flatMap((page) => [
    `# ${page.title}`,
    "",
    docsAddress(page.slug, site),
    "",
    page.markdown,
    "",
  ]);
  return new Response(parts.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};

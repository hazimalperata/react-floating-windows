import type { APIRoute } from "astro";
import { NAME, TAGLINES } from "../landing/facts";
import { docsAddress, docsAsMarkdown } from "../lib/docs-text";

// A short guide to the site for language models: what it is, then where each page is.
export const GET: APIRoute = ({ site }) => {
  if (site === undefined) throw new Error("The site address is not set");
  const pages = docsAsMarkdown(site);
  const lines = [
    `# ${NAME}`,
    "",
    `> ${TAGLINES[0]}`,
    "",
    "## Documentation",
    "",
    ...pages.map(
      (page) => `- [${page.title}](${docsAddress(page.slug, site)}): ${page.description}`,
    ),
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};

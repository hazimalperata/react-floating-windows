import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  if (site === undefined) throw new Error("The site address is not set");
  const map = new URL(`${import.meta.env.BASE_URL}sitemap-index.xml`, site).href;
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${map}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};

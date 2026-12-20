// Draws public/og.png, the one link-preview picture of the site: the built page /og/ photographed
// at 1200 by 630. Run `pnpm build` first, then `pnpm og`, and commit the picture. The site is
// served from dist/ on a throwaway local server, so no port of the dev or test servers is used.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(site, "dist");
const BASE = "/react-floating-windows/";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

if (!existsSync(join(dist, "og", "index.html"))) {
  throw new Error("dist/og/index.html is missing: run `pnpm build` first");
}

const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? "/", "http://local").pathname);
  const inside = path.startsWith(BASE) ? path.slice(BASE.length) : null;
  let file = inside === null ? null : normalize(join(dist, inside));
  if (file !== null && !file.startsWith(dist)) file = null;
  if (file !== null && existsSync(file) && statSync(file).isDirectory()) {
    file = join(file, "index.html");
  }
  if (file === null || !existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  response.end(readFileSync(file));
});

await new Promise((done) => server.listen(0, "127.0.0.1", done));
const { port } = server.address();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`http://127.0.0.1:${port}${BASE}og/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(site, "public", "og.png"), type: "png" });
  console.log("og: wrote public/og.png");
} finally {
  await browser.close();
  server.close();
}

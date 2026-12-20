// Serves dist/ on a throwaway local server for the scripts that photograph or record the built
// site (og.mjs, banner.mjs, demo.mjs). The port is chosen by the system, so no port of the dev or
// test servers is used. The site lives under a base path, as it does on GitHub Pages.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

export const site = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const BASE = "/react-floating-windows/";
const dist = join(site, "dist");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

/** Starts the server; resolves to the origin and a `close` function. */
export async function serveDist(requiredPage) {
  if (!existsSync(join(dist, requiredPage, "index.html"))) {
    throw new Error(`dist/${requiredPage}/index.html is missing: run \`pnpm build\` first`);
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
  return { origin: `http://127.0.0.1:${port}`, close: () => server.close() };
}

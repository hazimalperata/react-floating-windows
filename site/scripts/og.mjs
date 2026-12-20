// Draws public/og.png, the one link-preview picture of the site: the built page /og/ photographed
// at 1200 by 630. Run `pnpm build` first, then `pnpm og`, and commit the picture. The site is
// served from dist/ on a throwaway local server, so no port of the dev or test servers is used.
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { BASE, serveDist, site } from "./lib/serve.mjs";

const { origin, close } = await serveDist("og");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`${origin}${BASE}og/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(site, "public", "og.png"), type: "png" });
  console.log("og: wrote public/og.png");
} finally {
  await browser.close();
  close();
}

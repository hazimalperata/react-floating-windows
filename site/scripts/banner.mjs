// Draws ../docs/images/banner.webp, the picture at the top of the README: the built page /banner/
// photographed at 1280 by 440 with a device scale factor of 2 (2560 by 880), then converted by
// ffmpeg. It needs a build (`pnpm build`) and ffmpeg with libwebp on the PATH. Its output is
// committed; it lies outside the packed package, which ships only dist/.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { BASE, serveDist, site } from "./lib/serve.mjs";

const out = join(site, "..", "docs", "images", "banner.webp");
const work = mkdtempSync(join(tmpdir(), "rfw-banner-"));
const png = join(work, "banner.png");

const { origin, close } = await serveDist("banner");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 440 },
    deviceScaleFactor: 2,
  });
  await page.goto(`${origin}${BASE}banner/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: png, type: "png" });
} finally {
  await browser.close();
  close();
}

mkdirSync(join(site, "..", "docs", "images"), { recursive: true });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-quality", "88", out]);
rmSync(work, { recursive: true, force: true });
console.log(`banner: wrote docs/images/banner.webp (${statSync(out).size} bytes)`);

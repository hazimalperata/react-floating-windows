// Takes the frames a prototype is judged by. Usage:
//   node scripts/shots.mjs <direction 1-5> <port>
// Expects `vite preview --port <port> --strictPort` (or `vite --port`) to be serving the site.
// Writes shots/d<N>/*.jpg and prints console errors, page errors and horizontal overflow.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const [direction, port] = process.argv.slice(2);
if (!/^[1-5]$/.test(direction ?? "") || !/^\d+$/.test(port ?? "")) {
  console.error("usage: node scripts/shots.mjs <direction 1-5> <port>");
  process.exit(2);
}

const out = resolve(import.meta.dirname, "..", "shots", `d${direction}`);
mkdirSync(out, { recursive: true });
const url = (query = "") => `http://localhost:${port}/lab/${direction}/${query}`;
const problems = [];

async function capture(browser, name, { width, height, query = "", frames, fullPage = false }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: width < 600,
    isMobile: width < 600,
    reducedMotion: query.includes("motion=off") ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${name}: console error: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`${name}: page error: ${error.message}`));
  await page.goto(url(query), { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) problems.push(`${name}: horizontal overflow of ${overflow}px`);

  if (fullPage) {
    await page.screenshot({ path: resolve(out, `${name}-full.jpg`), fullPage: true, quality: 70 });
  } else {
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let i = 0; i < frames; i++) {
      const y = Math.round(((total - height) * i) / Math.max(1, frames - 1));
      await page.mouse.wheel(0, 0);
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(900);
      const index = String(i).padStart(2, "0");
      await page.screenshot({ path: resolve(out, `${name}-${index}.jpg`), quality: 70 });
    }
  }
  await context.close();
}

const browser = await chromium.launch();
try {
  await capture(browser, "desktop", { width: 1440, height: 900, frames: 8 });
  await capture(browser, "mobile", { width: 390, height: 844, frames: 4 });
  await capture(browser, "reduced", { width: 1440, height: 900, query: "?motion=off", fullPage: true });
} finally {
  await browser.close();
}

console.log(`shots: ${out}`);
if (problems.length > 0) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("no console errors, no page errors, no horizontal overflow");

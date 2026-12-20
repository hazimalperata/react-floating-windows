// Records ../docs/images/demo.webp, the animation in the README: the hero mat of the built landing
// page, with a window thrown, another resized, one snapped to a half, and one moved by the arrow
// keys. It needs a build (`pnpm build`) and ffmpeg with libwebp on the PATH. Its output is
// committed (it lies outside the packed package, which ships only dist/); run `pnpm demo` again
// only when the landing page's mat changes.
//
// A headless browser draws no pointer, so the script puts a small one on the page for the
// recording only: it is not part of the site. The frames come from the browser's screencast at
// twice the pixel density (Playwright's own video is drawn at the page's size and looks soft),
// are cropped to the mat and are converted to an animated WebP.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { BASE, serveDist, site } from "./lib/serve.mjs";

const VIEW = { width: 940, height: 660 };
const SCALE = 2;
const FPS = 16;
const QUALITY = Number(process.env.DEMO_QUALITY ?? 62);
const PAD = 22;
const PAD_BELOW = 8;
const out = join(site, "..", "docs", "images", "demo.webp");
const work = mkdtempSync(join(tmpdir(), "rfw-demo-"));

// A 20 px ink circle with a paper outline that follows the pointer and shrinks while it is down.
const POINTER = () => {
  const dot = document.createElement("div");
  dot.style.cssText =
    "position:fixed;left:0;top:0;width:20px;height:20px;box-sizing:border-box;border-radius:50%;" +
    "background:#141414;border:3px solid #faf6ec;pointer-events:none;z-index:2147483647;" +
    "opacity:0;transition:transform 90ms ease-out;will-change:transform";
  let x = 0;
  let y = 0;
  let down = false;
  const draw = () => {
    dot.style.transform = `translate(${x - 10}px, ${y - 10}px) scale(${down ? 0.8 : 1})`;
  };
  const attach = () => document.documentElement.append(dot);
  if (document.documentElement) attach();
  else addEventListener("DOMContentLoaded", attach);
  addEventListener(
    "pointermove",
    (event) => {
      x = event.clientX;
      y = event.clientY;
      dot.style.opacity = "1";
      draw();
    },
    true,
  );
  addEventListener(
    "pointerdown",
    () => {
      down = true;
      draw();
    },
    true,
  );
  addEventListener(
    "pointerup",
    () => {
      down = false;
      draw();
    },
    true,
  );
};

const { origin, close } = await serveDist("");
const browser = await chromium.launch();
const shots = [];
let mat;
try {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE });
  await context.addInitScript(POINTER);
  const page = await context.newPage();
  await page.goto(`${origin}${BASE}`, { waitUntil: "load" });
  await page.waitForSelector("[data-window]");
  await page.evaluate(() => document.fonts.ready);
  const matBox = async () => page.locator(".mat--hero").boundingBox();
  mat = await matBox();
  await page.evaluate((top) => window.scrollTo(0, top), mat.y - PAD);
  await page.waitForTimeout(400);
  mat = await matBox();

  const frame = (name) => page.locator(`[data-window][id$="${name}"]`);
  const titleOf = async (name) => {
    const box = await frame(name).locator(".titlebar").first().boundingBox();
    return { x: box.x + box.width * 0.35, y: box.y + box.height / 2 };
  };

  let at = { x: mat.x + mat.width / 2, y: mat.y + mat.height - 40 };
  await page.mouse.move(at.x, at.y);
  const pause = (ms) => page.waitForTimeout(ms);
  // Many small steps with a short wait each, paced by the clock so that a slow step does not
  // stretch the move. Eased so the pointer speeds up and slows down.
  const travel = async (to, ms, ease) => {
    const from = at;
    const begin = Date.now();
    for (;;) {
      const t = Math.min(1, (Date.now() - begin) / ms);
      const e = ease(t);
      await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
      if (t === 1) break;
      await pause(12);
    }
    at = to;
  };
  const glide = (to, ms) =>
    travel(to, ms, (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2));
  // A flick is linear and quick, and the button goes up right after it.
  const flick = (to, ms) => travel(to, ms, (t) => t);

  // The screencast sends a frame whenever the page changes, with the time it was drawn.
  const cdp = await context.newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = join(work, `f${String(shots.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    shots.push({ file, time: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 92,
    maxWidth: VIEW.width * SCALE,
    maxHeight: VIEW.height * SCALE,
    everyNthFrame: 1,
  });

  // 1. Throw the red window: slow grab, a little drag, then a flick to the right and up.
  const grab = await titleOf("hero-throw");
  await glide(grab, 500);
  await page.mouse.down();
  await pause(150);
  await glide({ x: grab.x - 30, y: grab.y + 24 }, 400);
  await flick({ x: grab.x + 250, y: grab.y - 26 }, 110);
  await page.mouse.up();
  await pause(1150);

  // 2. Resize the blue window from its top left corner, pulling it up and to the left.
  const blue = await frame("hero-resize").boundingBox();
  const corner = { x: blue.x + 1, y: blue.y + 1 };
  await glide(corner, 450);
  await page.mouse.down();
  await pause(150);
  await glide({ x: corner.x - 190, y: corner.y - 95 }, 900);
  await pause(150);
  await page.mouse.up();
  await pause(600);

  // 3. Drag the blue window to the left edge: the preview shows, and it lands as a half.
  const bar = await titleOf("hero-resize");
  await glide(bar, 400);
  await page.mouse.down();
  await pause(150);
  await glide({ x: mat.x + 3, y: mat.y + mat.height / 2 }, 900);
  await pause(600);
  await page.mouse.up();
  await pause(600);

  // 4. Click the red window's title bar where the snapped window does not cover it, to focus it,
  // then move it with the arrow keys (a key that reaches no window would scroll the page).
  const snapped = await frame("hero-resize").boundingBox();
  const redBar = await frame("hero-throw").locator(".titlebar").first().boundingBox();
  const red = {
    x: Math.max(redBar.x + redBar.width * 0.35, snapped.x + snapped.width + 36),
    y: redBar.y + redBar.height / 2,
  };
  await glide(red, 600);
  await page.mouse.down();
  await pause(80);
  await page.mouse.up();
  await pause(350);
  for (const key of [..."DDDDLLDD"]) {
    await page.keyboard.press(key === "D" ? "ArrowDown" : "ArrowLeft");
    await pause(90);
  }
  await pause(900);

  await cdp.send("Page.stopScreencast");
  await context.close();
} finally {
  await browser.close();
  close();
}

// The shots become a list with the time each stays on screen; ffmpeg turns it into a steady rate.
const list = shots.map((shot, index) => {
  const next = shots[index + 1]?.time ?? shot.time + 0.9;
  return `file '${shot.file.replaceAll("\\", "/")}'\nduration ${(next - shot.time).toFixed(4)}`;
});
list.push(`file '${shots.at(-1).file.replaceAll("\\", "/")}'`);
const listFile = join(work, "shots.txt");
writeFileSync(listFile, list.join("\n"));

// The screencast may send fewer pixels than asked for: the crop follows the real frame size.
const probe = execFileSync("ffprobe", [
  "-v",
  "error",
  "-show_entries",
  "stream=width",
  "-of",
  "csv=p=0",
  shots[0].file,
])
  .toString()
  .trim();
const factor = Number(probe) / VIEW.width;
const crop = {
  w: Number(probe),
  h: Math.round((mat.height + PAD + PAD_BELOW) * factor),
  y: Math.max(0, Math.round((mat.y - PAD) * factor)),
};
mkdirSync(join(site, "..", "docs", "images"), { recursive: true });
execFileSync("ffmpeg", [
  "-y",
  "-loglevel",
  "error",
  "-f",
  "concat",
  "-safe",
  "0",
  "-i",
  listFile,
  "-vf",
  `fps=${FPS},crop=${crop.w}:${crop.h}:0:${crop.y},scale=1040:-2:flags=lanczos`,
  "-loop",
  "0",
  "-c:v",
  "libwebp_anim",
  "-quality",
  String(QUALITY),
  "-compression_level",
  "6",
  out,
]);
const seconds = (shots.at(-1).time - shots[0].time + 0.9).toFixed(1);
rmSync(work, { recursive: true, force: true });
console.log(`demo: wrote docs/images/demo.webp (${statSync(out).size} bytes, about ${seconds} s)`);

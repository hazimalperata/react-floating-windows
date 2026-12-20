import { expect, test } from "@playwright/test";

const BASE_PATH = "/react-floating-windows/";

const HEADINGS = [
  "Stack them. Tile them. Throw them.",
  "Dress-up.",
  "No hands on the mouse.",
  "Hit every target.",
  "This is all of it.",
  "Drops into what you have.",
  "Take it home.",
];

test("the served HTML already holds the headline and every section heading", async ({
  request,
}) => {
  const response = await request.get(BASE_PATH);
  expect(response.status()).toBe(200);
  const html = await response.text();

  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
  const h1Text = h1.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(h1Text).toContain("Floating");
  expect(h1Text).toContain("windows");
  expect(h1Text).toContain("you style yourself");

  for (const heading of HEADINGS) {
    expect(html, heading).toContain(heading);
  }
});

test("the page loads clean, with the layout's title, from its own origin only", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? "").origin;
  const messages: string[] = [];
  const requests: string[] = [];
  const failed: string[] = [];

  page.on("console", (message) => messages.push(`${message.type()}: ${message.text()}`));
  page.on("pageerror", (error) => messages.push(`pageerror: ${error.message}`));
  page.on("request", (request) => requests.push(request.url()));
  page.on("response", (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });

  await page.goto(BASE_PATH, { waitUntil: "load" });
  // Hydration has finished when the windows exist: the mat renders them on the client only.
  await expect(page.locator("[data-window]").first()).toBeVisible();
  await page.waitForTimeout(2000);

  expect(messages).toEqual([]);
  expect(failed).toEqual([]);

  const title = await page.title();
  expect(title).toContain("react-floating-windows");
  expect(title).not.toContain("Toy Box");

  expect(requests.length).toBeGreaterThan(0);
  for (const url of requests) {
    const parsed = new URL(url);
    expect(parsed.origin, url).toBe(origin);
    expect(parsed.pathname.startsWith(BASE_PATH), url).toBe(true);
  }
});

test("a window is dragged by its title bar", async ({ page }) => {
  await page.goto(BASE_PATH, { waitUntil: "load" });
  const frame = page.locator("[data-window]").first();
  await expect(frame).toBeVisible();
  const titleBar = frame.locator(".titlebar").first();

  const before = await frame.boundingBox();
  const grip = await titleBar.boundingBox();
  if (!before || !grip) throw new Error("the window has no box");

  const x = grip.x + grip.width / 2;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 6 });
  await page.mouse.move(x + 120, y + 60, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(500);

  const after = await frame.boundingBox();
  if (!after) throw new Error("the window has no box");
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(80);
});

test("screenshots of the page, to look at", async ({ browser, baseURL }) => {
  for (const [name, width, height, mobile] of [
    ["desktop", 1440, 900, false],
    ["mobile", 390, 844, true],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const page = await context.newPage();
    await page.goto(baseURL ?? BASE_PATH, { waitUntil: "load" });
    await expect(page.locator("[data-window]").first()).toBeVisible();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `test-results/${name}-00.jpg`, quality: 70 });
    await context.close();
  }
});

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
  test.skip(process.env["SHOTS"] !== "1", "set SHOTS=1 (pnpm shots) to write the images");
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

test("the top bar, the hero and the closing section lead into the documentation", async ({
  page,
}) => {
  await page.goto(BASE_PATH, { waitUntil: "load" });
  const bar = page.locator("nav.topbar");
  const names = await bar
    .locator("a")
    .evaluateAll((links) =>
      links.map((link) => (link.textContent ?? "").replace(/\(opens in a new tab\)/, "").trim()),
    );
  expect(names).toEqual(["Docs", "Examples", "GitHub", "npm"]);
  await expect(bar.getByRole("link", { name: "Docs" })).toHaveAttribute(
    "href",
    `${BASE_PATH}docs/`,
  );
  await expect(bar.getByRole("link", { name: "Examples" })).toHaveAttribute(
    "href",
    `${BASE_PATH}examples/`,
  );
  await expect(page.locator(".hero").getByRole("link", { name: "Read the docs" })).toHaveAttribute(
    "href",
    `${BASE_PATH}docs/`,
  );
  const close = page.locator("#install");
  await expect(close.getByRole("link", { name: "Read the docs" })).toHaveAttribute(
    "href",
    `${BASE_PATH}docs/`,
  );
  await expect(close.getByRole("link", { name: "Examples" })).toHaveAttribute(
    "href",
    `${BASE_PATH}examples/`,
  );
});

test("a phone shows the minimize button and it works", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(baseURL ?? BASE_PATH, { waitUntil: "load" });
  const frame = page.locator('[data-window="hero-throw"]');
  await expect(frame).toBeVisible();
  const minimize = frame.locator(".wbtn--min");
  await expect(minimize).toBeVisible();
  await expect(frame).not.toHaveAttribute("data-stage", "minimized");
  await minimize.click();
  await expect(frame).toHaveAttribute("data-stage", "minimized");
  await context.close();
});

test("window titles are at least 15 px on desktop", async ({ page }) => {
  await page.goto(BASE_PATH, { waitUntil: "load" });
  const title = page.locator('[data-window="hero-throw"] .title');
  await expect(title).toBeVisible();
  const size = await title.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  expect(size).toBeGreaterThanOrEqual(15);
});

test("the first Dress-up skin looks different from the page's own windows", async ({ page }) => {
  await page.goto(BASE_PATH, { waitUntil: "load" });
  const own = page.locator('[data-window="hero-throw"] .body');
  const dressed = page.locator('[data-window="dress-one"] .body');
  await expect(dressed).toBeAttached();
  await page.locator(".swatch").first().click();
  const look = (node: Element) => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, radius: style.borderTopLeftRadius };
  };
  const a = await own.evaluate(look);
  const b = await dressed.evaluate(look);
  expect(b.background).not.toBe(a.background);
  expect(b.radius).not.toBe(a.radius);
});

// The control for the test below: it would also pass if nothing on the page ever animated.
test("with motion on, scrolling the page starts animations", async ({ page, isMobile }) => {
  test.skip(isMobile === true, "desktop width only");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE_PATH, { waitUntil: "load" });
  await expect(page.locator("[data-window]").first()).toBeVisible();
  await page.evaluate(async () => {
    const wait = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    const height = document.documentElement.scrollHeight;
    for (let y = 0; y <= height; y += 400) {
      window.scrollTo(0, y);
      await wait();
    }
  });
  const running = await page.evaluate(() => document.getAnimations().length);
  expect(running).toBeGreaterThan(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing animates after scrolling the whole page", async ({ page }) => {
    await page.goto(BASE_PATH, { waitUntil: "load" });
    await expect(page.locator("[data-window]").first()).toBeVisible();
    await page.evaluate(async () => {
      const wait = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const height = document.documentElement.scrollHeight;
      for (let y = 0; y <= height; y += 400) {
        window.scrollTo(0, y);
        await wait();
      }
      for (let y = height; y >= 0; y -= 400) {
        window.scrollTo(0, y);
        await wait();
      }
    });
    await page.waitForTimeout(500);
    const state = await page.evaluate(async () => {
      const transforms = () =>
        Array.from(document.querySelectorAll("*"), (node) => getComputedStyle(node).transform);
      const first = transforms();
      await new Promise((resolve) => setTimeout(resolve, 500));
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const second = transforms();
      return {
        animations: document.getAnimations().length,
        changed: first.filter((value, index) => value !== second[index]).length,
      };
    });
    expect(state.animations).toBe(0);
    expect(state.changed).toBe(0);
  });
});

test.describe("reduced motion and hover", () => {
  test.use({ reducedMotion: "reduce" });

  test("hovered pressables on the landing page have no transition", async ({ page }) => {
    await page.goto(BASE_PATH, { waitUntil: "load" });
    expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe("off");
    for (const selector of [".topbar__links a", ".sticker"]) {
      const target = page.locator(selector).first();
      await target.scrollIntoViewIfNeeded();
      await target.hover();
      const duration = await target.evaluate((el) => getComputedStyle(el).transitionDuration);
      expect(
        duration.split(",").every((d) => d.trim() === "0s"),
        `${selector}: ${duration}`,
      ).toBe(true);
    }
  });
});

import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

const BASE_PATH = "/react-floating-windows/";
const SITE = "https://hazimalperata.github.io/react-floating-windows/";

const DOC_PATHS = [
  "docs/",
  "docs/parts/",
  "docs/hooks/",
  "docs/styling/",
  "docs/motion/",
  "docs/keyboard/",
  "docs/snapping/",
  "docs/layout/",
  "docs/server-and-core/",
  "docs/migrating/",
  "docs/limits/",
];

/** Console messages and page errors. `except` names a page whose own failed load is expected. */
function watch(page: Page, except?: string) {
  const messages: string[] = [];
  page.on("console", (message) => {
    if (except !== undefined && message.location().url.includes(except)) return;
    messages.push(`${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => messages.push(`pageerror: ${error.message}`));
  return messages;
}

/** The frame of the window in a mat is the library's; its title bar is the part that describes itself. */
function titleBarOf(frame: Locator) {
  return frame.locator("[aria-describedby]").first();
}

/**
 * Waits until the window lies still, and gives its box. A thrown window glides on after it is let
 * go, one step per animation frame, for as long as the machine takes; so this counts frames, not time.
 */
async function atRest(frame: Locator) {
  await frame.evaluate(async (element) => {
    let last = "";
    for (let still = 0; still < 5;) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const { x, y } = element.getBoundingClientRect();
      const now = `${x} ${y}`;
      still = now === last ? still + 1 : 0;
      last = now;
    }
  });
  return frame.boundingBox();
}

async function waitForIsland(mat: Locator) {
  await expect(mat.locator("xpath=ancestor::astro-island[not(@ssr)]")).toHaveCount(1);
}

test.describe("the examples page", () => {
  test("shows eight live mats, and each example moves from the keyboard", async ({
    page,
    baseURL,
  }) => {
    const messages = watch(page);
    await page.goto(`${baseURL}examples/`, { waitUntil: "load" });
    const mats = page.locator(".example-mat");
    await expect(mats).toHaveCount(8);

    for (let index = 0; index < 8; index++) {
      const mat = mats.nth(index);
      await mat.scrollIntoViewIfNeeded();
      await waitForIsland(mat);
      const frames = mat.locator("[data-window]");
      await page.waitForTimeout(400);
      // An example that starts closed is opened through its own trigger first.
      if ((await frames.count()) === 0) {
        await mat.getByRole("button", { name: /^Open/ }).click();
      }
      const frame = frames.first();
      await expect(frame, `example ${index}`).toBeVisible();
      const before = await frame.boundingBox();
      if (!before) throw new Error("the window has no box");
      await titleBarOf(frame).focus();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(async () => ((await frame.boundingBox())?.x ?? 0) - before.x, {
          message: `example ${index}`,
        })
        .toBeCloseTo(16, 0);
    }
    expect(messages).toEqual([]);
  });

  test("each example has a heading, a sentence and a source that starts closed", async ({
    page,
    baseURL,
  }) => {
    await page.goto(`${baseURL}examples/`, { waitUntil: "load" });
    expect(await page.locator("main h2").count()).toBe(8);
    const sources = page.locator("details.example__source");
    await expect(sources).toHaveCount(8);
    for (let index = 0; index < 8; index++) {
      await expect(sources.nth(index)).not.toHaveAttribute("open", "");
    }
    await sources.first().locator("summary").click();
    await expect(sources.first().locator("pre")).toBeVisible();
  });

  test("the saved layout of the persist example has its own storage key", async ({
    page,
    baseURL,
  }) => {
    const keys = () => page.evaluate(() => Object.keys(localStorage));

    await page.goto(`${baseURL}examples/`, { waitUntil: "load" });
    const mat = page.locator(".example-mat").filter({ hasText: "persist.tsx" });
    await mat.scrollIntoViewIfNeeded();
    await waitForIsland(mat);
    const frame = mat.locator("[data-window]").first();
    await expect(frame).toBeVisible();
    await titleBarOf(frame).focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(keys).toHaveLength(1);
    const [examplesKey] = await keys();

    await page.goto(baseURL ?? BASE_PATH, { waitUntil: "load" });
    const landing = page.locator("[data-window]", { hasText: "Move me" }).first();
    await landing.scrollIntoViewIfNeeded();
    await expect(landing).toBeVisible();
    await titleBarOf(landing).focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await keys()).length).toBe(2);
    const landingKey = (await keys()).find((key) => key !== examplesKey);
    expect(landingKey).toBeTruthy();
    expect(landingKey).not.toBe(examplesKey);
  });

  test("the persist mat says that Reset keeps what the example saved", async ({
    page,
    baseURL,
  }) => {
    await page.goto(`${baseURL}examples/`, { waitUntil: "load" });
    const mat = page.locator(".example-mat").filter({ hasText: "persist.tsx" });
    await expect(mat.locator(".example-mat__note")).toContainText("Reset keeps it");
  });
});

test.describe("the 404 page", () => {
  test("is served for an unknown address, with a window that can be moved", async ({
    page,
    baseURL,
  }) => {
    // The preview answers an unknown address with the 404 page and the status 404, and the browser
    // logs that status for the document itself; nothing else may be logged.
    const messages = watch(page, "nothing-lives-here");
    await page.goto(`${baseURL}nothing-lives-here/`, { waitUntil: "load" });
    await expect(page.getByText("This page fell off the desk.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to the start" })).toHaveAttribute(
      "href",
      BASE_PATH,
    );
    await expect(page.getByRole("link", { name: "Read the docs" })).toHaveAttribute(
      "href",
      `${BASE_PATH}docs/`,
    );

    const frame = page.locator("[data-window]").first();
    await expect(frame).toBeVisible();
    const before = await frame.boundingBox();
    const grip = await frame.locator(".titlebar").boundingBox();
    if (!before || !grip) throw new Error("the window has no box");
    const x = grip.x + 40;
    const y = grip.y + grip.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 50, y + 30, { steps: 5 });
    await page.mouse.move(x + 100, y + 60, { steps: 5 });
    await page.mouse.up();
    const after = await atRest(frame);
    if (!after) throw new Error("the window has no box");
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(60);

    // The same window answers the keyboard like any other.
    const moved = after.x;
    await titleBarOf(frame).focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(async () => ((await frame.boundingBox())?.x ?? 0) - moved).toBeLessThan(-10);
    expect(messages).toEqual([]);
  });

  test("with reduced motion the window does not glide after release", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(`${baseURL}nothing-lives-here/`, { waitUntil: "load" });
    const frame = page.locator("[data-window]").first();
    await expect(frame).toBeVisible();
    const grip = await frame.locator(".titlebar").boundingBox();
    if (!grip) throw new Error("the window has no box");
    const x = grip.x + 40;
    const y = grip.y + grip.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 10, { steps: 3 });
    await page.mouse.move(x + 120, y + 20, { steps: 3 });
    const held = await frame.boundingBox();
    await page.mouse.up();
    await page.waitForTimeout(600);
    const settled = await frame.boundingBox();
    if (!held || !settled) throw new Error("the window has no box");
    expect(Math.abs(settled.x - held.x)).toBeLessThan(2);
    expect(Math.abs(settled.y - held.y)).toBeLessThan(2);
    await context.close();
  });
});

test.describe("the text for language models", () => {
  test("llms.txt is plain text with absolute addresses of the eleven pages", async ({
    request,
    baseURL,
  }) => {
    const response = await request.get(`${baseURL}llms.txt`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/plain");
    const text = await response.text();
    const lines = text.split("\n");
    expect(lines[0]).toBe("# react-floating-windows");
    expect(lines[2]?.startsWith("> ")).toBe(true);
    const entries = lines.filter((line) => line.startsWith("- ["));
    expect(entries).toHaveLength(11);
    for (const entry of entries) {
      expect(entry).toMatch(/^- \[[^\]]+\]\(https:\/\/[^)]+\): \S/);
    }
    for (const address of text.match(/https?:\/\/[^\s)]+/g) ?? []) {
      expect(address.startsWith(SITE), address).toBe(true);
    }
    expect(text).toContain(`(${SITE}docs/parts/)`);
  });

  test("llms-full.txt holds every page as Markdown with the examples' source inlined", async ({
    request,
    baseURL,
  }) => {
    const response = await request.get(`${baseURL}llms-full.txt`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/plain");
    const text = await response.text();

    const headings = text.split("\n").filter((line) => /^# [^#]/.test(line));
    expect(headings.length).toBeGreaterThanOrEqual(10);
    for (const path of DOC_PATHS) expect(text).toContain(`${SITE}${path}`);
    for (const address of text.match(/https:\/\/hazimalperata\.github\.io[^\s)]*/g) ?? []) {
      expect(address.startsWith(SITE), address).toBe(true);
    }
    // A link into the site must never be left relative.
    expect(text).not.toContain("](/react-floating-windows/");

    const first = readFileSync(new URL("../../examples/basic.tsx", import.meta.url), "utf8")
      .replace(/\r\n/g, "\n")
      .split("\n")[0];
    expect(first).toContain("react-floating-windows");
    expect(text).toContain(first as string);
    expect(text).not.toContain("import Example");
    expect(text).not.toContain("<Example");
  });

  test("robots.txt points at the site map", async ({ request, baseURL }) => {
    const response = await request.get(`${baseURL}robots.txt`);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain(`Sitemap: ${SITE}sitemap-index.xml`);
  });
});

test("the site map lists the landing page, the eleven pages and the examples, and nothing else", async ({
  request,
  baseURL,
}) => {
  const index = await request.get(`${baseURL}sitemap-index.xml`);
  expect(index.status()).toBe(200);
  const map = /<loc>([^<]*sitemap-0\.xml)<\/loc>/.exec(await index.text())?.[1];
  expect(map?.startsWith(SITE)).toBe(true);
  const sitemap = await request.get(`${baseURL}sitemap-0.xml`);
  const locations = [...(await sitemap.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map(
    (match) => match[1],
  );
  expect([...locations].sort()).toEqual(
    [SITE, ...DOC_PATHS.map((path) => `${SITE}${path}`), `${SITE}examples/`].sort(),
  );
});

test("every page carries a title, a description, a canonical address and its preview tags", async ({
  request,
  baseURL,
}) => {
  const paths = ["", ...DOC_PATHS, "examples/", "404.html"];
  for (const path of paths) {
    const response = await request.get(`${baseURL}${path}`);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    const meta = (property: string) =>
      new RegExp(`<meta[^>]*(?:property|name)="${property}"[^>]*content="([^"]*)"`).exec(html)?.[1];
    expect(/<title>[^<]+<\/title>/.test(html), path).toBe(true);
    expect(meta("description"), path).toBeTruthy();
    expect(meta("og:title"), path).toBeTruthy();
    expect(meta("og:description"), path).toBeTruthy();
    expect(meta("twitter:card"), path).toBeTruthy();
    const image = meta("og:image");
    expect(image?.startsWith(SITE), path).toBe(true);
    expect(/<link rel="canonical" href="https:\/\/[^"]+"/.test(html), path).toBe(true);
    if (path === "") {
      const picture = await request.get(`${baseURL}${image?.slice(SITE.length)}`);
      expect(picture.status()).toBe(200);
      expect(picture.headers()["content-type"]).toContain("image/png");
    }
  }
});

test("the picture's own page is kept out of search engines", async ({ request, baseURL }) => {
  const html = await (await request.get(`${baseURL}og/`)).text();
  expect(html).toMatch(/<meta name="robots" content="noindex/);
});

test.describe("search", () => {
  for (const path of ["docs/", ""]) {
    test(`opens on first use, finds a part, closes and gives the focus back (${path || "landing"})`, async ({
      page,
      baseURL,
    }) => {
      const messages = watch(page);
      const requests: string[] = [];
      page.on("request", (request) => requests.push(request.url()));
      await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
      await page.waitForTimeout(800);
      expect(requests.filter((url) => url.includes("pagefind"))).toEqual([]);

      const button = page.getByRole("button", { name: "Search" });
      await button.click();
      const dialog = page.getByRole("dialog", { name: "Search the documentation" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("searchbox")).toBeFocused();
      await page.keyboard.type("aspectRatio");

      const result = dialog.getByRole("link").first();
      await expect(result).toHaveAttribute("href", /^\/react-floating-windows\/docs\/parts\//);
      expect(requests.filter((url) => url.includes("pagefind")).length).toBeGreaterThan(0);

      // From the field to the first result with the keyboard, and back out.
      await page.keyboard.press("ArrowDown");
      await expect(result).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(button).toBeFocused();
      expect(messages).toEqual([]);
    });
  }

  test("the slash key opens it, and Enter on a result goes to the page", async ({
    page,
    baseURL,
  }) => {
    await page.goto(`${baseURL}docs/hooks/`, { waitUntil: "load" });
    await page.keyboard.press("/");
    const dialog = page.getByRole("dialog", { name: "Search the documentation" });
    await expect(dialog).toBeVisible();
    await page.keyboard.type("aspectRatio");
    await expect(dialog.getByRole("link").first()).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/react-floating-windows\/docs\/parts\//);
  });

  test("a search with no match says so", async ({ page, baseURL }) => {
    await page.goto(`${baseURL}docs/`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Search" }).click();
    await page.keyboard.type("zzzzqqqq");
    await expect(page.getByRole("dialog").getByText("Nothing found for")).toBeVisible();
  });

  test("only the documentation is indexed", async ({ page, baseURL }) => {
    await page.goto(`${baseURL}docs/`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Search" }).click();
    // A heading of the landing page that no documentation page has.
    await page.keyboard.type("Dress-up");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Nothing found for")).toBeVisible();
  });
});

test("both top bars list the same links in the same order, then the search button", async ({
  page,
  baseURL,
}) => {
  const read = async (path: string) => {
    await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
    const bar = page.getByRole("navigation", { name: "Project" });
    return bar
      .locator("a, button")
      .evaluateAll((items) =>
        items.map((item) => (item.textContent ?? "").replace(/\(opens in a new tab\)/, "").trim()),
      );
  };
  const expected = ["Docs", "Examples", "GitHub", "npm", "Search"];
  expect((await read("")).slice(-5)).toEqual(expected);
  expect((await read("docs/")).slice(-5)).toEqual(expected);
  await expect(
    page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: "Examples" }),
  ).toHaveAttribute("href", `${BASE_PATH}examples/`);
});

// 320 px is the narrowest width the site must hold without scrolling sideways. Down to 360 the bar
// is the name and one row; at 320 a third row is allowed, sideways scrolling never is.
for (const width of [320, 360, 375, 390]) {
  for (const path of ["", "docs/", "docs/parts/", "examples/", "nothing-lives-here/"]) {
    test(`the top bar at ${width} px stays inside the screen (${path || "landing"})`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({
        viewport: { width, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
      const bar = page.getByRole("navigation", { name: "Project" });
      const boxes = await bar
        .locator("a, button, .topbar__name, .topbar-docs__name")
        .evaluateAll((items) =>
          items.map((item) => {
            const box = item.getBoundingClientRect();
            return { top: Math.round(box.top), right: box.right, height: box.height };
          }),
        );
      // Items of one row differ by a pixel or two in height; a new row starts a whole item lower.
      const tops = boxes.map((box) => box.top).sort((x, y) => x - y);
      const rows = tops.filter(
        (top, index) => index === 0 || top - (tops[index - 1] ?? 0) > 8,
      ).length;
      expect(rows).toBeLessThanOrEqual(width >= 360 ? 2 : 3);
      for (const box of boxes) {
        expect(box.right).toBeLessThanOrEqual(width);
        expect(box.height).toBeGreaterThanOrEqual(24);
      }
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(widths.scroll).toBeLessThanOrEqual(widths.client);
      await context.close();
    });
  }
}

test("the examples and the 404 page fit a phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  for (const path of ["examples/", "nothing-lives-here/"]) {
    await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(widths.scroll, path).toBeLessThanOrEqual(widths.client);
  }
  await context.close();
});

test("screenshots of the new pages, to look at", async ({ browser, baseURL }) => {
  test.skip(process.env["SHOTS"] !== "1", "set SHOTS=1 to write the images");
  for (const [name, width, height, mobile] of [
    ["1440", 1440, 900, false],
    ["390", 390, 844, true],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const page = await context.newPage();
    await page.goto(`${baseURL}examples/`, { waitUntil: "load" });
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y);
        await new Promise((done) => setTimeout(done, 120));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/examples-${name}.png`, fullPage: true });

    await page.goto(`${baseURL}nothing-lives-here/`, { waitUntil: "load" });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/notfound-${name}.png`, fullPage: true });

    await page.goto(`${baseURL}docs/`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Search" }).click();
    await page.keyboard.type("aspectRatio");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/search-${name}.png` });

    await page.goto(baseURL ?? BASE_PATH, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    await page.screenshot({
      path: `test-results/landing-bar-${name}.png`,
      clip: { x: 0, y: 0, width, height: 140 },
    });
    await page.goto(`${baseURL}docs/parts/`, { waitUntil: "load" });
    await page.screenshot({
      path: `test-results/docs-bar-${name}.png`,
      clip: { x: 0, y: 0, width, height: 140 },
    });
    await context.close();
  }
});

test("a scrolling table is named from its own header cells, and is focusable", async ({
  page,
  baseURL,
}) => {
  await page.goto(`${baseURL}docs/parts/`, { waitUntil: "load" });
  const card = page.locator(".table-card").first();
  await expect(card).toHaveAttribute("tabindex", "0");
  await expect(card).toHaveAttribute("aria-label", /^Table: Part, /);
  await expect(card).not.toHaveAttribute("role", "region");
});

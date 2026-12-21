import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const BASE_PATH = "/react-floating-windows/";

// The eleven pages, each with the file the generator wrote for it.
const PAGES = [
  ["docs/", "index"],
  ["docs/parts/", "parts"],
  ["docs/hooks/", "hooks"],
  ["docs/styling/", "styling"],
  ["docs/motion/", "motion"],
  ["docs/keyboard/", "keyboard"],
  ["docs/snapping/", "snapping"],
  ["docs/layout/", "layout"],
  ["docs/server-and-core/", "server-and-core"],
  ["docs/migrating/", "migrating"],
  ["docs/limits/", "limits"],
] as const;

function readSource(file: string) {
  const text = readFileSync(
    new URL(`../src/content/docs/${file}.mdx`, import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const [, front = "", body = ""] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  const title = /^title: "(.*)"$/m.exec(front)?.[1] ?? "";

  // The first paragraph: the first line outside a fence that is plain prose.
  let fenced = false;
  let paragraph = "";
  for (const line of body.split("\n")) {
    if (line.startsWith("```")) {
      fenced = !fenced;
      continue;
    }
    if (fenced || line.trim() === "") continue;
    if (/^(import |#|<|[*|>]|\d+\.)/.test(line)) continue;
    // A page can open with a list (Known limits): its first item then stands in.
    paragraph = line.replace(/^- /, "");
    break;
  }
  const fences = (body.match(/^```/gm) ?? []).length / 2;
  const examples = (body.match(/<Example /g) ?? []).length;
  return { title, paragraph, blocks: fences + examples };
}

/** Text as a reader sees it: tags gone, entities decoded, quotes and spacing flattened. */
function plain(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ");
}

function markdownToText(markdown: string) {
  return markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

for (const [path, file] of PAGES) {
  test.describe(path, () => {
    const source = readSource(file);

    test("the HTML holds the heading, the first paragraph and highlighted code", async ({
      request,
    }) => {
      const response = await request.get(`${BASE_PATH}${path}`);
      expect(response.status()).toBe(200);
      const html = await response.text();

      const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
      expect(plain(h1).trim()).toBe(source.title);

      // A paragraph can be long; its first words prove it is there.
      const words = markdownToText(source.paragraph).split(" ").slice(0, 8).join(" ");
      expect(words.length).toBeGreaterThan(10);
      expect(plain(html)).toContain(words);

      expect((html.match(/<pre[\s>]/g) ?? []).length).toBeGreaterThanOrEqual(source.blocks);

      // Highlighting happens at build time: nothing about it is sent to the browser.
      expect(html.toLowerCase()).not.toContain("shiki");
    });

    test("loads clean, fits a phone, and marks the current page once", async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      const messages: string[] = [];
      const requests: string[] = [];
      page.on("console", (message) => messages.push(`${message.type()}: ${message.text()}`));
      page.on("pageerror", (error) => messages.push(`pageerror: ${error.message}`));
      page.on("request", (request) => requests.push(request.url()));

      await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
      await page.waitForTimeout(500);

      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(widths.scroll).toBeLessThanOrEqual(widths.client);
      expect(await page.locator('nav[aria-label="Pages"] a[aria-current="page"]').count()).toBe(1);
      expect(await page.locator("h1").count()).toBe(1);
      expect(requests.filter((url) => /shiki/i.test(url))).toEqual([]);
      expect(messages).toEqual([]);
      await context.close();
    });
  });
}

test.describe("Getting started", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("the live example runs, moves from the keyboard and resets", async ({ page, baseURL }) => {
    await page.goto(`${baseURL}docs/`, { waitUntil: "load" });
    const mat = page.locator(".example-mat").first();
    await mat.scrollIntoViewIfNeeded();
    const frame = mat.locator("[data-window]").first();
    await expect(frame).toBeVisible();
    await expect(mat.getByRole("button", { name: "Open notes" })).toBeVisible();

    const titleBar = frame.locator("[aria-describedby]").first();
    const start = await frame.boundingBox();
    if (!start) throw new Error("the window has no box");
    await titleBar.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => ((await frame.boundingBox())?.x ?? 0) - start.x)
      .toBeCloseTo(16, 0);

    await mat.getByRole("button", { name: "Reset" }).click();
    await expect
      .poll(
        async () => ((await mat.locator("[data-window]").first().boundingBox())?.x ?? 0) - start.x,
      )
      .toBeCloseTo(0, 0);
  });

  test("the copy button copies the block and says Copied", async ({ page, baseURL }) => {
    await page.goto(`${baseURL}docs/`, { waitUntil: "load" });
    const card = page.locator(".code-card").first();
    const button = card.locator("[data-copy]");
    await button.click();
    await expect(button).toHaveText("Copied");
    const expected = (await card.locator("pre").first().textContent())?.trim();
    expect(expected).toBe("npm install react-floating-windows");
    expect((await page.evaluate(() => navigator.clipboard.readText())).trim()).toBe(expected);
  });
});

test("on Parts at 390 px the table scrolls inside its card and the page does not", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(`${baseURL}docs/parts/`, { waitUntil: "load" });
  const card = page.locator(".table-card").first();
  const sizes = await card.evaluate((element) => ({
    scroll: element.scrollWidth,
    client: element.clientWidth,
    overflow: getComputedStyle(element).overflowX,
  }));
  expect(sizes.overflow).toBe("auto");
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  const page_ = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(page_.scroll).toBeLessThanOrEqual(page_.client);
  await context.close();
});

test("the page list is a disclosure on a phone and a list of tabs on a wide screen", async ({
  browser,
  baseURL,
}) => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const narrow = await phone.newPage();
  await narrow.goto(`${baseURL}docs/parts/`, { waitUntil: "load" });
  const details = narrow.locator("details.page-list");
  await expect(details).not.toHaveAttribute("open", "");
  await details.locator("summary").click();
  await expect(narrow.locator('nav[aria-label="Pages"] a').first()).toBeVisible();
  await phone.close();

  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const wide = await desk.newPage();
  await wide.goto(`${baseURL}docs/parts/`, { waitUntil: "load" });
  await expect(wide.locator("details.page-list summary")).toBeHidden();
  await expect(wide.locator('nav[aria-label="Pages"] a').first()).toBeVisible();
  await expect(wide.getByRole("navigation", { name: "On this page" })).toBeVisible();
  await desk.close();
});

test("screenshots of three pages, to look at", async ({ browser, baseURL }) => {
  test.skip(process.env["SHOTS"] !== "1", "set SHOTS=1 (pnpm shots) to write the images");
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
    for (const [slug, path] of [
      ["getting-started", "docs/"],
      ["parts", "docs/parts/"],
      ["styling", "docs/styling/"],
    ] as const) {
      await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
      // The mats hydrate when they scroll into view; a slow scroll to the end wakes them all.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((done) => setTimeout(done, 120));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(800);
      await page.screenshot({
        path: `test-results/docs-${slug}-${name}.png`,
        fullPage: true,
      });
    }
    await context.close();
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("a documentation page is switched off and its pressables do not transition", async ({
    page,
  }) => {
    await page.goto(`${BASE_PATH}docs/parts/`);
    expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe("off");
    const press = page.locator(".press").first();
    await press.hover();
    const duration = await press.evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(
      duration.split(",").every((d) => d.trim() === "0s"),
      duration,
    ).toBe(true);
  });
});

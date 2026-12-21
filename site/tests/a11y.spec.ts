import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGES = [
  { name: "the landing page", path: "" },
  { name: "Getting started", path: "docs/" },
  { name: "Parts", path: "docs/parts/" },
  { name: "the examples page", path: "examples/" },
];

/**
 * Waits until the page's islands have hydrated, so the scan sees the windows and not the server's
 * boundary. Some islands hydrate when they scroll into view, so each is brought into view first.
 */
async function settle(page: Page) {
  await page.waitForLoadState("load");
  const islands = page.locator("astro-island");
  for (let index = 0; index < (await islands.count()); index++) {
    await islands.nth(index).scrollIntoViewIfNeeded();
  }
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  // Text that is still fading in has less contrast than it ends up with. Scroll-driven animations
  // have a timeline of their own and never finish by themselves.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => a.timeline === document.timeline && a.playState === "running").length,
      ),
    )
    .toBe(0);
}

for (const { name, path } of PAGES) {
  test(`axe finds no violation on ${name}`, async ({ page, baseURL }) => {
    await page.goto(`${baseURL}${path}`, { waitUntil: "load" });
    await settle(page);
    const results = await new AxeBuilder({ page }).analyze();
    const report = results.violations.map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => `${node.target.join(" ")}  ${node.html.slice(0, 120)}`),
    }));
    expect(report, `axe violations on ${path || "the landing page"}`).toEqual([]);
  });
}

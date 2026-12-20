import { expect, test } from "@playwright/test";

const BASE_PATH = "/react-floating-windows/";

// The landing styles are one stylesheet per concern, and the build may split and order them as it
// likes. These tests look at the built page, so they catch an order that differs from the import
// order in the source.

for (const width of [1001, 1024, 1060, 1100, 1180, 1280, 1440, 1920]) {
  test(`at ${width}px no heading shape covers the heading or its first paragraph, and each lies in the column`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE_PATH);
    await page.evaluate(() => document.fonts.ready);

    const report = await page.evaluate(() => {
      type Box = { left: number; top: number; right: number; bottom: number };
      const heads = [...document.querySelectorAll<HTMLElement>(".section__head")];
      return heads.map((head) => {
        const headBox = head.getBoundingClientRect();
        const column = (head.closest(".section") ?? head).getBoundingClientRect();
        const shapes: Box[] = [];
        for (const pseudo of ["::before", "::after"]) {
          const s = getComputedStyle(head, pseudo);
          if (s.content === "none" || s.display === "none") continue;
          const w = parseFloat(s.width);
          const h = parseFloat(s.height);
          const left = headBox.right - parseFloat(s.right) - w;
          const top = headBox.top + parseFloat(s.top);
          // The bounding box of the rotated rectangle, as the eye sees it.
          const m = new DOMMatrix(s.transform === "none" ? undefined : s.transform);
          const cx = left + w / 2;
          const cy = top + h / 2;
          const offsets: [number, number][] = [
            [-w / 2, -h / 2],
            [w / 2, -h / 2],
            [w / 2, h / 2],
            [-w / 2, h / 2],
          ];
          const corners = offsets.map(([x, y]): [number, number] => [
            cx + m.a * x + m.c * y,
            cy + m.b * x + m.d * y,
          ]);
          shapes.push({
            left: Math.min(...corners.map((c) => c[0])),
            right: Math.max(...corners.map((c) => c[0])),
            top: Math.min(...corners.map((c) => c[1])),
            bottom: Math.max(...corners.map((c) => c[1])),
          });
        }
        // Line by line, so a wrapped title is not measured as one wide box.
        const lines: Box[] = [];
        for (const el of head.children) {
          const range = document.createRange();
          range.selectNodeContents(el);
          for (const r of range.getClientRects()) {
            if (r.width > 0 && r.height > 0)
              lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
          }
        }
        const hit = (a: Box, b: Box) =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        return {
          title: head.textContent?.slice(0, 30) ?? "",
          shapeCount: shapes.length,
          overlaps: shapes.flatMap((s) => lines.filter((l) => hit(s, l))).length,
          outside: shapes.filter((s) => s.left < column.left - 1 || s.right > column.right + 1)
            .length,
        };
      });
    });

    expect(report.length).toBeGreaterThan(5);
    // The shapes must exist at these widths; a test that finds none proves nothing.
    expect(report.filter((r) => r.shapeCount === 2).length).toBeGreaterThan(5);
    for (const r of report) {
      expect(r.overlaps, `${r.title}: shape over text`).toBe(0);
      expect(r.outside, `${r.title}: shape outside the column`).toBe(0);
    }
  });
}

test("a rule in sections.css beats the equal rule in base.css in the built page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE_PATH);
  // base.css gives .section__head a 760px limit; sections.css lifts it so the shape pair can sit
  // at the right end of the row.
  const head = page.locator(".section__head").first();
  const maxWidth = await head.evaluate((el) => getComputedStyle(el).maxWidth);
  expect(maxWidth).toBe("none");
  expect(await head.evaluate((el) => getComputedStyle(el).position)).toBe("relative");
});

test("a modifier class in sections.css beats the .code base rule in base.css", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE_PATH);
  // base.css sets 13px on .code; each variant in sections.css sets its own size.
  const size = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize);
  expect(await size(".code--big")).toBe("14px");
  expect(await size(".code--sticker")).toBe("12.5px");
  expect(await size(".code--layout")).toBe("12px");
});

test("on a phone the sections.css code padding beats the one in base.css", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE_PATH);
  const padding = await page
    .locator(".code--big")
    .first()
    .evaluate((el) => getComputedStyle(el).padding);
  expect(padding).toBe("16px");
});

test("on a phone every window sits at its phone place and every title can be read", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE_PATH);
  await page.waitForTimeout(500);
  const report = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".window")].map((el) => {
      const title = el.querySelector<HTMLElement>(".title");
      return {
        title: title?.textContent ?? "",
        cut: title ? title.scrollWidth > title.clientWidth : true,
        width: el.getBoundingClientRect().width,
      };
    }),
  );
  expect(report.length).toBeGreaterThan(8);
  for (const r of report) {
    expect(r.cut, `${r.title}: title is cut off`).toBe(false);
    // The desktop places are 300 px and wider for the hero and 210 px for the small windows.
    expect(r.width, `${r.title}: window kept its desktop size`).toBeLessThanOrEqual(310);
  }
  const hero = report.find((r) => r.title === "Throw me");
  expect(hero?.width).toBe(250);
});

test("no window takes focus while the page loads", async ({ page }) => {
  await page.goto(BASE_PATH);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
});

for (const width of [1280, 1440]) {
  test(`at ${width}px the badge cards stay inside their section and overlap no more than at rest`, async ({
    browser,
  }) => {
    type Box = { left: number; top: number; right: number; bottom: number };
    // The list's top sits at 60% of the viewport: the cards are being read.
    const measure = async (reducedMotion: "reduce" | "no-preference") => {
      const context = await browser.newContext({
        reducedMotion,
        viewport: { width, height: 900 },
      });
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:4341${BASE_PATH}`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const result = await page.evaluate(async () => {
        const list = document.querySelector<HTMLElement>(".badges")!;
        const target = window.innerHeight * 0.6;
        window.scrollBy(0, list.getBoundingClientRect().top - target);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const section = (list.closest("section") ?? list.parentElement!).getBoundingClientRect();
        const boxes = [...list.querySelectorAll<HTMLElement>(".badge")].map((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
        return {
          motion: document.documentElement.dataset.motion,
          section: {
            left: section.left,
            top: section.top,
            right: section.right,
            bottom: section.bottom,
          },
          boxes,
        };
      });
      await context.close();
      return result;
    };
    const area = (a: Box, b: Box) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

    const rest = await measure("reduce");
    const mid = await measure("no-preference");
    expect(rest.motion).toBe("off");
    expect(mid.motion).toBe("on");
    expect(mid.boxes.length).toBeGreaterThan(5);
    for (const [i, b] of mid.boxes.entries()) {
      expect(b.left, `badge ${i} left of the section`).toBeGreaterThanOrEqual(mid.section.left);
      expect(b.right, `badge ${i} right of the section`).toBeLessThanOrEqual(mid.section.right);
      expect(b.top, `badge ${i} above the section`).toBeGreaterThanOrEqual(mid.section.top);
      expect(b.bottom, `badge ${i} below the section`).toBeLessThanOrEqual(mid.section.bottom);
    }
    for (let i = 0; i < mid.boxes.length; i++) {
      for (let j = i + 1; j < mid.boxes.length; j++) {
        expect(
          area(mid.boxes[i]!, mid.boxes[j]!),
          `badges ${i} and ${j} overlap more than at rest`,
        ).toBeLessThanOrEqual(area(rest.boxes[i]!, rest.boxes[j]!) + 1);
      }
    }
  });
}

test("on the examples page the kicker keeps the blue the design gives it over the docs yellow", async ({
  page,
}) => {
  await page.goto(`${BASE_PATH}examples/`);
  const background = await page
    .locator(".examples .kicker")
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const blue = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.backgroundColor = "var(--blue)";
    document.body.append(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
  expect(background).toBe(blue);
  expect(blue).not.toBe("");
});

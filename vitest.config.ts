import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";

type Point = { x: number; y: number };

/**
 * A real mouse drag through Playwright. Its events are trusted, so the browser's own default
 * actions happen as they would for a person: a native drag of an image or of selected text
 * starts, and cancels the pointer, unless the page prevents it. Points are in the coordinates
 * of the page that holds the test frame (see `toPage` in the tests).
 */
const mouseDrag: BrowserCommand<[from: Point, to: Point, steps?: number]> = async (
  { page },
  from,
  to,
  steps = 16,
) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
};

/** Switches `prefers-reduced-motion` of the test page. Switch it back in a `finally`. */
const reducedMotion: BrowserCommand<[reduce: boolean]> = async ({ page }, reduce) => {
  await page.emulateMedia({ reducedMotion: reduce ? "reduce" : "no-preference" });
};

declare module "vitest/browser" {
  interface BrowserCommands {
    reducedMotion: (reduce: boolean) => Promise<void>;
    mouseDrag: (from: Point, to: Point, steps?: number) => Promise<void>;
  }
}

// The examples import the package by its name, as a consumer does; inside this repository the
// name resolves to the source.
const alias = [
  {
    find: /^react-floating-windows$/,
    replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)),
  },
  {
    find: /^react-floating-windows\/core$/,
    replacement: fileURLToPath(new URL("./src/core/index.ts", import.meta.url)),
  },
];

// BROWSERS=chromium,firefox limits the browser project to some engines. Default is all three.
const browsers = (process.env.BROWSERS ?? "chromium,firefox,webkit")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "core",
          environment: "node",
          include: ["tests/core/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "scripts",
          environment: "node",
          include: ["tests/scripts/**/*.test.ts"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "ssr",
          environment: "node",
          include: ["tests/ssr/**/*.test.{ts,tsx}"],
        },
      },
      {
        // Listed so that Vite does not optimize it mid-run and reload the page under a test.
        optimizeDeps: { include: ["axe-core"] },
        resolve: { alias },
        test: {
          name: "browser",
          // Focus and the pointer are shared by every test page of one browser, and the tests
          // assert on both. Files that ran side by side made a real click in Firefox stall.
          fileParallelism: false,
          include: ["tests/react/**/*.test.{ts,tsx}"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: browsers.map((browser) => ({ browser })) as {
              browser: "chromium" | "firefox" | "webkit";
            }[],
            // Trusted mouse input, for what dispatched events cannot show (a native drag).
            commands: { mouseDrag, reducedMotion },
          },
        },
      },
    ],
  },
});

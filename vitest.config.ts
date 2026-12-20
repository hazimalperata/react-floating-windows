import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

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
          name: "ssr",
          environment: "node",
          include: ["tests/ssr/**/*.test.{ts,tsx}"],
        },
      },
      {
        // Listed so that Vite does not optimize it mid-run and reload the page under a test.
        optimizeDeps: { include: ["axe-core"] },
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
          },
        },
      },
    ],
  },
});

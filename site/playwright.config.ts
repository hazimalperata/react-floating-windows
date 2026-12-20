import { defineConfig, devices } from "@playwright/test";

const origin = "http://127.0.0.1:4341";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `${origin}/react-floating-windows/` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The tests look at the built site, as it is deployed. `pnpm check` has just built it
    // (scripts/test-built.mjs sets the variable), so it only serves what is in dist/.
    command: process.env.SITE_PREBUILT
      ? "pnpm preview --host 127.0.0.1"
      : "pnpm build && pnpm preview --host 127.0.0.1",
    url: `${origin}/react-floating-windows/`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

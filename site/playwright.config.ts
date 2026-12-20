import { defineConfig, devices } from "@playwright/test";

const origin = "http://127.0.0.1:4341";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `${origin}/react-floating-windows/` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The tests look at the built site, as it is deployed.
    command: "pnpm build && pnpm preview --host 127.0.0.1",
    url: `${origin}/react-floating-windows/`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

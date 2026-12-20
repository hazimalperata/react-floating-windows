/**
 * Runs the browser tests against the build that is already in dist/, for `pnpm check`, which has
 * just built it. Plain `pnpm test` builds first. The variable is set here, not in the script
 * line, because a script line cannot set one on every platform.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
const run = spawnSync(process.execPath, [cli, "test", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, SITE_PREBUILT: "1" },
});
process.exit(run.status ?? 1);

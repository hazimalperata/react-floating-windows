// Runs only the screenshot tests, which write images into test-results/ and are skipped otherwise.
// The variable is set here because `SHOTS=1 command` does not work in every shell pnpm uses.
import { spawnSync } from "node:child_process";

const run = spawnSync("pnpm", ["exec", "playwright", "test", "--grep", "screenshots"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, SHOTS: "1" },
});
process.exit(run.status ?? 1);

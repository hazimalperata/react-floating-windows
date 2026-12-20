// Builds the package, installs it into the Next.js app in tests/next from a tarball, builds and
// starts that app, and checks that the parts work from a Server Component, from a Client
// Component, and with a layout computed on the server. Needs the network (npm registry) and takes
// minutes, so it is not part of `pnpm check`.
//
// Everything happens in a temporary directory outside the repository. The server it starts is
// stopped by process id, never by name, and the directory is removed, also on failure.
import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, connect } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const windows = process.platform === "win32";
// A short name: node_modules paths get long on Windows.
const work = mkdtempSync(join(tmpdir(), "rwm-"));
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", CI: "1" };

let server = null;
let port = 0;
const started = Date.now();

function step(message) {
  console.log(`check-next: [${Math.round((Date.now() - started) / 1000)}s] ${message}`);
}

function fail(message, output) {
  throw Object.assign(new Error(message), { output });
}

// Runs a command to completion. pnpm and npm are .cmd files on Windows and need a shell there;
// the command then goes in as one string (arguments with a shell are deprecated), quoted here.
function run(command, args, options = {}) {
  const viaShell = windows && options.shell === true;
  const result = viaShell
    ? spawnSync([command, ...args.map((arg) => JSON.stringify(arg))].join(" "), {
        cwd: options.cwd ?? root,
        env,
        encoding: "utf8",
        shell: true,
        maxBuffer: 64 * 1024 * 1024,
      })
    : spawnSync(command, args, {
        cwd: options.cwd ?? root,
        env,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (result.status !== 0) {
    fail(`\`${command} ${args.join(" ")}\` exited with ${result.status ?? result.error}`, output);
  }
  return output;
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port: assigned } = probe.address();
      probe.close(() => resolvePort(assigned));
    });
  });
}

function accepts(target) {
  return new Promise((resolveAccepts) => {
    const socket = connect(target, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      resolveAccepts(true);
    });
    socket.once("error", () => resolveAccepts(false));
  });
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

async function stopServer() {
  if (server === null) return;
  const child = server;
  server = null;
  if (child.exitCode === null) {
    if (windows) {
      // The whole tree: `next start` may hand the work to a child process.
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }
    await new Promise((resolveExit) => {
      if (child.exitCode !== null) resolveExit();
      else child.once("exit", resolveExit);
    });
  }
  for (let attempt = 0; attempt < 20 && (await accepts(port)); attempt++) await sleep(250);
  if (await accepts(port)) fail(`port ${port} is still taken after the server was stopped`);
}

async function main() {
  step("building the package");
  run("pnpm", ["build"], { shell: true });

  step("packing it");
  const packDir = join(work, "pack");
  mkdirSync(packDir);
  run("pnpm", ["pack", "--pack-destination", packDir], { shell: true });
  const tarball = readdirSync(packDir).find((file) => file.endsWith(".tgz"));
  if (tarball === undefined) fail("pnpm pack made no tarball");

  step("copying the fixture and installing its dependencies");
  const app = join(work, "app");
  cpSync(join(root, "tests/next"), app, {
    recursive: true,
    filter: (source) => !/[\\/](node_modules|\.next)([\\/]|$)/.test(source),
  });
  const manifestPath = join(app, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.dependencies["react-window-modals"] = `file:../pack/${tarball}`;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  run("npm", ["install", "--no-audit", "--no-fund"], { cwd: app, shell: true });

  const nextBin = join(app, "node_modules/next/dist/bin/next");

  step("next build");
  const buildOutput = run(process.execPath, [nextBin, "build"], { cwd: app });
  const warnings = buildOutput
    .split(/\r?\n/)
    .filter((line) => /warn|deprecat/i.test(line) && /react-window-modals/i.test(line));
  if (warnings.length > 0)
    fail(`the build warns about the package:\n${warnings.join("\n")}`, buildOutput);

  port = await freePort();
  step(`next start on port ${port}`);
  let serverLog = "";
  server = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: app,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: !windows,
  });
  server.stdout.on("data", (chunk) => (serverLog += chunk));
  server.stderr.on("data", (chunk) => (serverLog += chunk));
  server.once("exit", (code) => {
    if (code !== null && server !== null) serverLog += `\n[server exited with ${code}]`;
  });
  for (let attempt = 0; !(await accepts(port)); attempt++) {
    if (attempt > 240) fail("the server did not start", serverLog);
    if (server.exitCode !== null) fail("the server exited before it was ready", serverLog);
    await sleep(250);
  }

  step("requesting the routes");
  const base = `http://127.0.0.1:${port}`;
  const routes = {
    "/server": ["Server"],
    "/client": ["Client"],
    "/layout-on-server": ["Layout on server", 'data-testid="resolved">300<'],
  };
  for (const [route, extra] of Object.entries(routes)) {
    const response = await fetch(base + route);
    if (response.status !== 200) fail(`${route} answered ${response.status}`, serverLog);
    const html = await response.text();
    if (!/<button[^>]*>Open notes<\/button>/.test(html))
      fail(`${route} has no trigger button`, html);
    if (!html.includes("data-window-surface")) fail(`${route} has no boundary element`, html);
    for (const text of extra) {
      if (!html.includes(text)) fail(`${route} does not contain ${text}`, html);
    }
  }

  step("driving it in Chromium");
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const problems = [];
    page.on("console", (message) => {
      if (message.type() === "error" || /hydrat/i.test(message.text())) {
        problems.push(`console.${message.type()}: ${message.text()}`);
      }
    });
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

    // Dragging by the title bar moves the window.
    await page.goto(`${base}/server`);
    const frame = page.locator('[data-window="notes"]');
    await frame.waitFor({ state: "visible" });
    const before = await frame.boundingBox();
    const bar = await page.locator('[data-window="notes"] > div').first().boundingBox();
    if (before === null || bar === null) fail("the window has no box");
    const startX = bar.x + 20;
    const startY = bar.y + bar.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 60, startY + 40, { steps: 8 });
    await page.mouse.move(startX + 120, startY + 80, { steps: 8 });
    await page.mouse.up();
    const after = await frame.boundingBox();
    if (after === null) fail("the window vanished after the drag");
    if (Math.abs(after.x - before.x - 120) > 2 || Math.abs(after.y - before.y - 80) > 2) {
      fail(
        `the window did not follow the drag: from ${before.x},${before.y} to ${after.x},${after.y}, expected +120,+80`,
      );
    }

    // The same tree in a Client Component hydrates too.
    await page.goto(`${base}/client`);
    await page.locator('[data-window="notes"]').waitFor({ state: "visible" });

    // The layout computed on the server places the window.
    await page.goto(`${base}/layout-on-server`);
    const placed = page.locator('[data-window="notes"]');
    await placed.waitFor({ state: "visible" });
    const surface = await page.locator("[data-window-surface]").boundingBox();
    const box = await placed.boundingBox();
    if (surface === null || box === null) fail("no boxes on /layout-on-server");
    if (Math.round(box.x - surface.x) !== 40 || Math.round(box.y - surface.y) !== 30) {
      fail(`the window is at ${box.x - surface.x},${box.y - surface.y}, the layout says 40,30`);
    }

    if (problems.length > 0) fail(`the browser logged:\n${problems.join("\n")}`);
  } finally {
    await browser.close();
  }
}

let failure = null;
try {
  await main();
} catch (error) {
  failure = error;
} finally {
  try {
    await stopServer();
  } catch (error) {
    failure ??= error;
  }
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (error) {
    failure ??= error;
  }
}

if (failure !== null) {
  if (failure.output) console.error(String(failure.output).slice(-6000));
  console.error(`check-next: FAILED: ${failure.message}`);
  process.exit(1);
}
console.log(`check-next: ok (${Math.round((Date.now() - started) / 1000)}s)`);

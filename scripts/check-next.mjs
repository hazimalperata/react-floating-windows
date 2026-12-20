// Builds the package, installs it into the Next.js app in tests/next from a tarball, builds and
// starts that app, and checks that the parts work from a Server Component, from a Client
// Component, and with a layout computed on the server. Needs the network (npm registry) and takes
// minutes, so it is not part of `pnpm check`.
//
// Everything happens in a temporary directory outside the repository. The server it starts is
// stopped by process id, never by name, and the directory is removed, also on failure and when
// the script is interrupted (SIGINT, SIGTERM). A signal that cannot be caught (a hard kill, which
// is all that `child.kill("SIGINT")` does on Windows) leaves the directory behind; the next run
// removes such leftovers.
import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer, connect } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const windows = process.platform === "win32";
const MARKER = ".check-next";

// Directories of earlier runs that were killed without a chance to clean up. Only ones this
// script made (they hold the marker) and that are old enough not to belong to a run in progress.
for (const name of readdirSync(tmpdir())) {
  const dir = join(tmpdir(), name);
  try {
    if (
      name.startsWith("rwm-") &&
      existsSync(join(dir, MARKER)) &&
      Date.now() - statSync(dir).mtimeMs > 60 * 60 * 1000
    ) {
      rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    // Still in use (an orphaned server on Windows holds files); the next run tries again.
  }
}

// A short name: node_modules paths get long on Windows.
const work = mkdtempSync(join(tmpdir(), "rwm-"));
writeFileSync(join(work, MARKER), "");
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", CI: "1" };

let server = null;
let serverExited = false;
let browser = null;
let port = 0;
const running = new Set();
const started = Date.now();

function step(message) {
  console.log(`check-next: [${Math.round((Date.now() - started) / 1000)}s] ${message}`);
}

function fail(message, output) {
  throw Object.assign(new Error(message), { output });
}

function killTree(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (windows) {
    // The whole tree: pnpm, npm and `next start` hand the work to child processes.
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
}

// Runs a command to completion, failing after `timeoutMs` with a message naming the step. pnpm
// and npm are .cmd files on Windows and need a shell there; the command then goes in as one
// string (arguments with a shell are deprecated), quoted here. Asynchronous, so a signal is
// handled while a step runs.
function run(label, timeoutMs, command, args, options = {}) {
  const viaShell = windows && options.shell === true;
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(
      viaShell ? [command, ...args.map((arg) => JSON.stringify(arg))].join(" ") : command,
      viaShell ? [] : args,
      {
        cwd: options.cwd ?? root,
        env,
        shell: viaShell,
        detached: !windows,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    running.add(child);
    let output = "";
    let timedOut = false;
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    const finish = (status) => {
      clearTimeout(timer);
      running.delete(child);
      if (timedOut) {
        rejectRun(
          Object.assign(new Error(`${label} did not finish within ${timeoutMs / 1000} s`), {
            output,
          }),
        );
      } else if (status !== 0) {
        rejectRun(Object.assign(new Error(`${label} failed (exit ${status})`), { output }));
      } else {
        resolveRun(output);
      }
    };
    child.once("error", () => finish(-1));
    child.once("close", (code) => finish(code));
  });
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

/** How long the stopped server gets to exit before the script gives up on it. */
const STOP_TIMEOUT_MS = 15_000;

async function stopServer() {
  if (server === null) return;
  const child = server;
  server = null;
  if (!serverExited) {
    killTree(child);
    const exited = await new Promise((resolveExit) => {
      if (serverExited) {
        resolveExit(true);
        return;
      }
      const timer = setTimeout(() => resolveExit(false), STOP_TIMEOUT_MS);
      child.once("exit", () => {
        clearTimeout(timer);
        resolveExit(true);
      });
    });
    if (!exited) {
      fail(
        `the server (pid ${child.pid}) did not exit within ${STOP_TIMEOUT_MS / 1000} s of being stopped; it may still be running`,
      );
    }
  }
  for (let attempt = 0; attempt < 20 && (await accepts(port)); attempt++) await sleep(250);
  if (await accepts(port)) {
    fail(`port ${port} is still taken after the server (pid ${child.pid}) was stopped`);
  }
}

// One cleanup for the normal end, a failure and the signal handlers; calling it twice returns
// the first call's result.
let cleaning = null;
function cleanup() {
  cleaning ??= (async () => {
    const problems = [];
    for (const child of running) killTree(child);
    if (browser !== null) await browser.close().catch(() => undefined);
    try {
      await stopServer();
    } catch (error) {
      problems.push(error);
    }
    try {
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch (error) {
      problems.push(error);
    }
    return problems;
  })();
  return cleaning;
}

// The first signal cleans up; a second one, while that runs, exits at once and leaves whatever
// is left (the next run removes the directory; a server still running is named by the first).
let interrupted = false;
for (const [signal, code] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
  ["SIGBREAK", 149],
]) {
  process.on(signal, () => {
    if (interrupted) {
      console.error(`check-next: ${signal} again, exiting without finishing the cleanup`);
      process.exit(code);
    }
    interrupted = true;
    console.error(`check-next: ${signal}, cleaning up (interrupt again to exit at once)`);
    void cleanup().then((problems) => {
      for (const problem of problems) console.error(`check-next: cleanup: ${problem.message}`);
      process.exit(code);
    });
  });
}

async function main() {
  step("building the package");
  await run("pnpm build", 5 * 60_000, "pnpm", ["build"], { shell: true });

  step("packing it");
  const packDir = join(work, "pack");
  mkdirSync(packDir);
  await run("pnpm pack", 2 * 60_000, "pnpm", ["pack", "--pack-destination", packDir], {
    shell: true,
  });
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
  manifest.dependencies["react-floating-windows"] = `file:../pack/${tarball}`;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  await run("npm install", 10 * 60_000, "npm", ["install", "--no-audit", "--no-fund"], {
    cwd: app,
    shell: true,
  });
  // The fixture's ranges let new releases in: the versions in the log tell a red run caused by
  // one of them from one caused by the package.
  const resolved = ["next", "react", "react-dom", "typescript"].map((name) => {
    const installed = join(app, "node_modules", name, "package.json");
    const version = existsSync(installed)
      ? JSON.parse(readFileSync(installed, "utf8")).version
      : "not installed";
    return `${name} ${version}`;
  });
  step(`installed ${resolved.join(", ")}`);

  const nextBin = join(app, "node_modules/next/dist/bin/next");

  step("next build");
  const buildOutput = await run("next build", 10 * 60_000, process.execPath, [nextBin, "build"], {
    cwd: app,
  });
  const warnings = buildOutput
    .split(/\r?\n/)
    .filter((line) => /warn|deprecat/i.test(line) && /react-floating-windows/i.test(line));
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
  server.once("exit", (code, signal) => {
    serverExited = true;
    serverLog += `\n[server exited with ${code ?? signal}]`;
  });
  for (let attempt = 0; !(await accepts(port)); attempt++) {
    if (attempt > 240) fail("the server did not start", serverLog);
    if (serverExited) fail("the server exited before it was ready", serverLog);
    await sleep(250);
  }
  // An open port is not proof that it is our server: something else may have taken it between
  // choosing it and binding it.
  if (serverExited)
    fail("the server exited although the port is open: another process holds it", serverLog);

  step("requesting the routes");
  const base = `http://127.0.0.1:${port}`;
  const routes = {
    "/server": ["<h1>Server</h1>"],
    "/client": ["<h1>Client</h1>"],
    "/layout-on-server": ["<h1>Layout on server</h1>", 'data-testid="resolved">300<'],
  };
  for (const [route, extra] of Object.entries(routes)) {
    if (serverExited) fail("the server exited while the routes were requested", serverLog);
    const response = await fetch(base + route, { signal: AbortSignal.timeout(30_000) }).catch(
      (error) => fail(`${route} did not answer within 30 s (${error.message})`, serverLog),
    );
    if (response.status !== 200) fail(`${route} answered ${response.status}`, serverLog);
    const html = await response.text();
    if (!html.includes(extra[0])) {
      fail(
        `${route} was not answered by the fixture (no ${extra[0]}); another process on the port?`,
        html,
      );
    }
    if (!/<button[^>]*>Open notes<\/button>/.test(html))
      fail(`${route} has no trigger button`, html);
    if (!html.includes("data-window-surface")) fail(`${route} has no boundary element`, html);
    for (const text of extra) {
      if (!html.includes(text)) fail(`${route} does not contain ${text}`, html);
    }
  }

  step("driving it in Chromium");
  const { chromium } = await import("playwright");
  browser = await chromium.launch({
    headless: true,
    // Playwright would otherwise exit on a signal before our cleanup has run.
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
  });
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
}
const problems = await cleanup();
failure ??= problems[0] ?? null;

if (failure !== null) {
  if (failure.output) console.error(String(failure.output).slice(-6000));
  console.error(`check-next: FAILED: ${failure.message}`);
  process.exit(1);
}
console.log(`check-next: ok (${Math.round((Date.now() - started) / 1000)}s)`);

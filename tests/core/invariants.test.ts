import { isDeepStrictEqual } from "node:util";
import { describe, it } from "vitest";
import { zoneRect } from "../../src/core/geometry/zones";
import { parseLayout } from "../../src/core/layout";
import type {
  GestureHandle,
  Layout,
  WindowConfig,
  WindowManagerOptions,
  WindowManagerState,
} from "../../src/core/manager-types";
import { createWindowManager } from "../../src/core/store";
import {
  DEFAULT_GRAB_AREA,
  type Length,
  type PositionValue,
  type Rect,
  type ResizeDirection,
  type Size,
  type SnapOptions,
  type SnapZone,
  type ZoneSplit,
} from "../../src/core/types";

// A seeded random walk over the store's public API. After every action it checks what must
// always hold, whatever happened before. A failure names the seed and prints every action up to
// that point, so it can be replayed by hand.

type Mode = "clean" | "reentrant";

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POOL = ["a", "b", "c", "d", "e", "f", "constructor", "__proto__"];
const DIRECTIONS: ResizeDirection[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];
const ZONES: SnapZone[] = ["left", "right", "top-left", "top-right", "bottom-left", "bottom-right"];
const DEFAULT_MIN: Size = { width: 120, height: 80 };
const EPS = 1e-6;
/** Ratios the store takes (1e-6 to 1e6) and ones it must ignore; the harness does not check the former. */
const EXOTIC_RATIOS = [1e-320, 1e-7, 1e-6, 1e6, 1e7, 1e300, Infinity];
const HUGE = [1e300, -1e300, 1e308, -1e308];
const takenRatio = (r: number) => r >= 1e-6 && r <= 1e6;

function deepFreeze(value: unknown): void {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return;
  for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  Object.freeze(value);
}

const soundRect = (r: Rect | null | undefined): boolean =>
  r !== null &&
  r !== undefined &&
  [r.x, r.y, r.width, r.height].every(Number.isFinite) &&
  r.width >= 0 &&
  r.height >= 0;

const measured = (b: Size) => b.width > 0 && b.height > 0;

function run(seed: number, mode: Mode, steps: number): void {
  const rnd = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)] as T;
  const chance = (p: number) => rnd() < p;
  const between = (lo: number, hi: number) => lo + rnd() * (hi - lo);
  const int = (lo: number, hi: number) => Math.floor(between(lo, hi + 1));

  const log: string[] = [];
  const fail = (what: string, detail?: unknown): never => {
    const lines = log.map((line, i) => `  ${i}: ${line}`).join("\n");
    const extra = detail === undefined ? "" : `\n${JSON.stringify(detail)}`;
    throw new Error(`seed ${seed} (${mode}), after action ${log.length - 1}: ${what}${extra}
actions:\n${lines}`);
  };

  const randomSnap = (): Partial<SnapOptions> => {
    const s: Partial<SnapOptions> = {};
    if (chance(0.5)) s.edges = chance(0.5);
    if (chance(0.5)) s.windows = chance(0.5);
    if (chance(0.5)) s.zones = chance(0.5);
    if (chance(0.5)) s.linkedResize = chance(0.5);
    // `undefined` and NaN are type-legal values a caller passes when a prop is unset or broken.
    // Grids too small to divide by are what the soundness path has to survive.
    if (chance(0.4)) s.grid = pick([null, 8, 20, 50, undefined, NaN, 1e-320, 1e-7, 1e-6, 0.001]);
    if (chance(0.3)) s.threshold = chance(0.1) ? undefined : int(4, 20);
    return s;
  };

  const options: WindowManagerOptions = {
    keepInBounds: pick(["full", "titlebar"] as const),
    snap: randomSnap(),
    cascadeOffset: chance(0.7) ? 32 : int(10, 60),
  };
  if (chance(0.3)) options.grabArea = { width: int(20, 120), height: int(16, 48) };
  const m = createWindowManager(options);
  const grab = options.grabArea ?? DEFAULT_GRAB_AREA;
  const version = m.getLayout().version;
  /** The limits as the harness believes them, to check the store against. */
  const limits = new Map<string, { min: Size; ratio: number | undefined }>();
  const unregisters = new Map<string, (options?: { forget?: boolean }) => void>();
  const staleUnregisters: ((options?: { forget?: boolean }) => void)[] = [];
  let handle: { id: string; g: GestureHandle } | null = null;
  const staleHandles: { id: string; g: GestureHandle }[] = [];
  const saved: Layout[] = [];

  let events: string[] = [];
  let depth = 0;
  m.subscribe(() => {
    events.push("state");
    if (mode === "reentrant" && chance(0.05)) reenter();
  });
  const lastRect = new Map<string, Rect>();
  for (const id of POOL) {
    m.subscribeRect(id, (rect) => {
      lastRect.set(id, rect);
      events.push(`rect:${id}`);
      if (mode === "reentrant" && chance(0.03)) reenter();
    });
  }

  function reenter(): void {
    if (depth > 2) return;
    depth++;
    try {
      const id = pick(POOL);
      const act = pick([
        "activate",
        "close",
        "open",
        "moveTo",
        "minimize",
        "restore",
        "unregister",
      ]);
      log.push(`  (inside a listener) ${act} ${id}`);
      if (act === "moveTo") m.moveTo(id, { x: int(-100, 900), y: int(-100, 700) });
      else if (act === "unregister") unregisters.get(id)?.();
      else if (act === "activate") m.activate(id);
      else if (act === "close") m.close(id);
      else if (act === "open") m.open(id);
      else if (act === "minimize") m.minimize(id);
      else m.restore(id);
    } finally {
      depth--;
    }
  }

  const randomLength = (): Length => (chance(0.3) ? `${int(10, 100)}%` : int(40, 900));
  const randomPosition = (): PositionValue =>
    chance(0.2) ? "center" : chance(0.2) ? `${int(0, 80)}%` : int(-200, 1000);

  function register(): string {
    const free = POOL.filter((id) => !Object.hasOwn(m.getSnapshot().windows, id));
    if (free.length === 0) return "register: none free";
    const id = pick(free);
    const config: WindowConfig = { id, open: chance(0.7) };
    if (chance(0.95)) config.size = { width: randomLength(), height: randomLength() };
    if (chance(0.7)) config.position = { x: randomPosition(), y: randomPosition() };
    let min = DEFAULT_MIN;
    let ratio: number | undefined;
    if (chance(0.3)) {
      min = { width: int(50, 300), height: int(40, 200) };
      config.minSize = min;
    }
    if (chance(0.2)) {
      config.maxSize = { width: chance(0.3) ? Infinity : int(200, 1000), height: int(150, 800) };
    }
    if (chance(0.15)) {
      ratio = between(0.5, 3);
      config.aspectRatio = ratio;
    } else if (chance(0.05)) {
      config.aspectRatio = pick(EXOTIC_RATIOS);
      // A ratio the store takes at an extreme is not checked; one it ignores leaves no ratio.
      ratio = undefined;
    }
    if (chance(0.15)) config.alwaysOnTop = true;
    if (chance(0.3)) config.snap = chance(0.3) ? false : randomSnap();
    limits.set(id, { min, ratio });
    const unregister = m.register(config);
    const old = unregisters.get(id);
    if (old !== undefined) staleUnregisters.push(old);
    unregisters.set(id, unregister);
    return `register ${JSON.stringify(config)}`;
  }

  /** `undefined` leaves a setting alone and `null` clears it, as `configure` defines. */
  function maybe<T>(make: () => T): T | null | undefined {
    return chance(0.15) ? undefined : chance(0.2) ? null : make();
  }

  function configure(id: string, known: boolean): string {
    const patch: Parameters<typeof m.configure>[1] = {};
    if (chance(0.3)) patch.title = maybe(() => `t${int(0, 9)}`);
    if (chance(0.3)) patch.minSize = maybe(() => ({ width: int(50, 300), height: int(40, 200) }));
    if (chance(0.2))
      patch.maxSize = maybe(() => ({ width: int(200, 1000), height: int(150, 800) }));
    if (chance(0.15)) patch.aspectRatio = maybe(() => between(0.5, 3));
    else if (chance(0.05)) patch.aspectRatio = pick(EXOTIC_RATIOS);
    if (chance(0.3)) patch.alwaysOnTop = maybe(() => chance(0.5));
    if (chance(0.3)) patch.snap = maybe(() => (chance(0.3) ? false : randomSnap()));
    m.configure(id, patch);
    const l = limits.get(id);
    if (known && l !== undefined) {
      if (patch.minSize !== undefined) l.min = patch.minSize ?? DEFAULT_MIN;
      const wanted = patch.aspectRatio;
      if (wanted === null) l.ratio = undefined;
      else if (wanted !== undefined && !EXOTIC_RATIOS.includes(wanted)) l.ratio = wanted;
      // An exotic ratio is either ignored (the old one stays) or taken and then not checked.
      else if (wanted !== undefined && takenRatio(wanted)) l.ratio = undefined;
    }
    return `configure ${id} ${JSON.stringify(patch)}`;
  }

  function step(s: WindowManagerState): string {
    const anyId = () => (s.ids.length > 0 && chance(0.9) ? pick(s.ids) : pick(POOL));
    const B = s.bounds;
    const id1 = (act: (id: string) => void): string => {
      const id = anyId();
      act(id);
      return id;
    };
    const ops: [number, () => string][] = [
      [0.08, register],
      [
        0.04,
        () => {
          const id = anyId();
          const forget = chance(0.2);
          unregisters.get(id)?.(forget ? { forget } : undefined);
          return `unregister ${id}${forget ? " forget" : ""}`;
        },
      ],
      [0.01, () => `forget ${id1((id) => m.forget(id))}`],
      [
        0.01,
        () => {
          if (staleUnregisters.length > 0) pick(staleUnregisters)();
          return "stale unregister";
        },
      ],
      [
        0.04,
        () => {
          const b = chance(0.1)
            ? { width: 0, height: 0 }
            : chance(0.1)
              ? { width: int(30, 150), height: int(20, 100) }
              : { width: between(200, 1400), height: between(150, 1000) };
          m.setBounds(b);
          return `setBounds ${JSON.stringify(b)}`;
        },
      ],
      [0.04, () => `open ${id1((id) => m.open(id))}`],
      [0.03, () => `close ${id1((id) => m.close(id))}`],
      [0.02, () => `toggle ${id1((id) => m.toggle(id))}`],
      [0.03, () => `activate ${id1((id) => m.activate(id))}`],
      [0.03, () => `minimize ${id1((id) => m.minimize(id))}`],
      [0.03, () => `maximize ${id1((id) => m.maximize(id))}`],
      [0.02, () => `toggleMaximize ${id1((id) => m.toggleMaximize(id))}`],
      [
        0.03,
        () => {
          const id = anyId();
          const zone = chance(0.05) ? ("middle" as SnapZone) : pick(ZONES);
          m.snap(id, zone);
          return `snap ${id} ${zone}`;
        },
      ],
      [0.03, () => `restore ${id1((id) => m.restore(id))}`],
      [
        0.03,
        () => {
          const values = [0.3, 0.5, 0.62, 0, 1, -0.2, 1.5, NaN, undefined];
          const patch: Partial<ZoneSplit> = {};
          for (const key of ["x", "yLeft", "yRight"] as const) {
            if (chance(0.5)) patch[key] = pick(values);
          }
          m.setZoneSplit(patch);
          return `setZoneSplit ${JSON.stringify(patch)}`;
        },
      ],
      [0.03, () => `reveal ${id1((id) => m.reveal(id))}`],
      [
        0.03,
        () => {
          const id = anyId();
          const p = { x: int(-500, 1500), y: int(-500, 1200) };
          m.moveTo(id, p);
          return `moveTo ${id} ${JSON.stringify(p)}`;
        },
      ],
      [
        0.02,
        () => {
          const id = anyId();
          const p = { x: int(-300, 300), y: int(-300, 300) };
          m.moveBy(id, p);
          return `moveBy ${id} ${JSON.stringify(p)}`;
        },
      ],
      [
        0.02,
        () => {
          const id = anyId();
          const p = { width: int(0, 1200), height: int(0, 900) };
          m.resizeTo(id, p);
          return `resizeTo ${id} ${JSON.stringify(p)}`;
        },
      ],
      [
        0.02,
        () => {
          const id = anyId();
          const p = { width: int(-300, 300), height: int(-300, 300) };
          m.resizeBy(id, p);
          return `resizeBy ${id} ${JSON.stringify(p)}`;
        },
      ],
      [
        0.03,
        () => {
          // A snapped window is where a resize moves a line, so it gets its own actions.
          const snapped = s.ids.filter((id) => s.windows[id]?.stage === "snapped");
          if (snapped.length === 0) return "resize snapped: none";
          const id = pick(snapped);
          const axis = [-60, 0, 40] as const;
          const p = { width: pick(axis), height: pick(axis) };
          m.resizeBy(id, p);
          return `resizeBy snapped ${id} ${JSON.stringify(p)}`;
        },
      ],
      [
        0.03,
        () => {
          const snapped = s.ids.filter((id) => s.windows[id]?.stage === "snapped");
          if (snapped.length === 0) return "begin resize snapped: none";
          const id = pick(snapped);
          const kind = { resize: pick(DIRECTIONS) };
          const p = { x: between(0, B.width), y: between(0, B.height) };
          const g = m.beginGesture(id, kind, p);
          if (g !== null) {
            if (handle !== null) staleHandles.push(handle);
            handle = { id, g };
          }
          return `beginGesture snapped ${id} ${JSON.stringify(kind)} ${JSON.stringify(p)} -> ${g !== null}`;
        },
      ],
      [
        0.02,
        () => {
          const id = anyId();
          const r = {
            x: int(-300, 1000),
            y: int(-300, 800),
            width: int(0, 1000),
            height: int(0, 800),
          };
          m.setRect(id, r);
          return `setRect ${id} ${JSON.stringify(r)}`;
        },
      ],
      [
        0.04,
        () => {
          const id = anyId();
          return configure(id, Object.hasOwn(s.windows, id));
        },
      ],
      [
        0.02,
        () => {
          const patch: Parameters<typeof m.setOptions>[0] = {};
          if (chance(0.5)) patch.snap = randomSnap();
          if (chance(0.3)) patch.cascadeOffset = int(10, 60);
          m.setOptions(patch);
          return `setOptions ${JSON.stringify(patch)}`;
        },
      ],
      [
        0.06,
        () => {
          const id = anyId();
          const kind = chance(0.6) ? ("move" as const) : { resize: pick(DIRECTIONS) };
          const p = { x: between(-20, B.width + 20), y: between(-20, B.height + 20) };
          const g = m.beginGesture(id, kind, p);
          if (g !== null) {
            if (handle !== null) staleHandles.push(handle);
            handle = { id, g };
          }
          return `beginGesture ${id} ${JSON.stringify(kind)} ${JSON.stringify(p)} -> ${g !== null}`;
        },
      ],
      [
        0.02,
        () => {
          const id = anyId();
          const x = pick(HUGE);
          const y = pick(HUGE);
          const act = pick(["moveBy", "moveTo", "resizeBy", "resizeTo"] as const);
          if (act === "moveBy") m.moveBy(id, { x, y });
          else if (act === "moveTo") m.moveTo(id, { x, y });
          else if (act === "resizeBy") m.resizeBy(id, { width: x, height: y });
          else m.resizeTo(id, { width: Math.abs(x), height: Math.abs(y) });
          return `${act} ${id} huge ${x} ${y}`;
        },
      ],
      [
        0.18,
        () => {
          if (handle === null) return "update: none";
          const huge = chance(0.05);
          const p = huge
            ? { x: pick(HUGE), y: pick(HUGE) }
            : { x: between(-200, B.width + 200), y: between(-200, B.height + 200) };
          handle.g.update(p);
          return `update ${handle.id} ${JSON.stringify(p)}`;
        },
      ],
      [
        0.04,
        () => {
          if (handle === null) return "commit: none";
          handle.g.commit();
          staleHandles.push(handle);
          handle = null;
          return "commit";
        },
      ],
      [
        0.02,
        () => {
          if (handle === null) return "cancel: none";
          handle.g.cancel();
          staleHandles.push(handle);
          handle = null;
          return "cancel";
        },
      ],
      [
        0.01,
        () => {
          if (staleHandles.length === 0) return "stale: none";
          const h = pick(staleHandles);
          const act = pick(["update", "commit", "cancel"] as const);
          if (act === "update") h.g.update({ x: int(0, 800), y: int(0, 600) });
          else if (act === "commit") h.g.commit();
          else h.g.cancel();
          return `stale ${act}`;
        },
      ],
      [
        0.02,
        () => {
          const gap = chance(0.5) ? 0 : int(0, 20);
          m.tile(gap);
          return `tile ${gap}`;
        },
      ],
      [0.02, () => (m.cascade(), "cascade")],
      [0.02, () => (m.activateNext(), "activateNext")],
      [0.02, () => (m.activatePrevious(), "activatePrevious")],
      [0.02, () => (saved.push(JSON.parse(JSON.stringify(m.getLayout())) as Layout), "save")],
      [
        0.02,
        () => {
          const i = int(0, saved.length - 1);
          const layout = saved[i];
          if (layout === undefined) return "setLayout: none";
          m.setLayout(layout);
          return `setLayout saved[${i}]`;
        },
      ],
    ];

    const total = ops.reduce((sum, [w]) => sum + w, 0);
    const r = rnd() * total;
    let acc = 0;
    for (const [w, op] of ops) {
      acc += w;
      if (r < acc) return op();
    }
    return (ops.at(-1) as [number, () => string])[1]();
  }

  for (let i = 0; i < steps; i++) {
    const before = m.getSnapshot();
    // Serialised only for `forget` steps below: doing it on every step made the test time out
    // under load.
    const layoutBefore = m.getLayout();
    deepFreeze(before);
    events = [];
    log.push("(running)");
    const at = log.length - 1;
    let desc: string;
    try {
      desc = step(before);
    } catch (error) {
      return fail(`an action threw: ${error instanceof Error ? error.stack : String(error)}`);
    }
    log[at] = desc;
    const s = m.getSnapshot();
    const stateCalls = events.filter((e) => e === "state").length;

    if (mode === "clean") {
      if (s !== before && stateCalls !== 1) fail(`changed with ${stateCalls} notifications`);
      // `forget` of a pending entry keeps the snapshot but tells listeners, because `getLayout()`
      // answers differently (documented on the action).
      const forgotLayout =
        desc.startsWith("forget ") &&
        JSON.stringify(m.getLayout()) !== JSON.stringify(layoutBefore);
      if (s === before && stateCalls !== 0 && !forgotLayout) {
        fail(`unchanged with ${stateCalls} notifications`);
      }
      const firstState = events.indexOf("state");
      if (firstState !== -1 && events.slice(firstState).some((e) => e.startsWith("rect:"))) {
        fail("a rectangle listener was called after the state listener", events);
      }
    }
    if (desc.startsWith("stale ") && s !== before) fail("a stale handle changed the snapshot");
    // The end of a gesture always clears it, whatever the soundness check made of the rectangle.
    if ((desc === "commit" || desc === "cancel") && s.gesture !== null) {
      fail("a gesture is still in the snapshot after it ended", s.gesture);
    }

    // Registry: ids, windows and order agree.
    const keys = Object.keys(s.windows);
    if (new Set(s.ids).size !== s.ids.length) fail("duplicate ids");
    if (keys.length !== s.ids.length || !s.ids.every((id) => Object.hasOwn(s.windows, id))) {
      fail("ids and windows disagree", { ids: s.ids, keys });
    }
    const idSet = new Set(s.ids);
    if (
      s.order.length !== s.ids.length ||
      new Set(s.order).size !== s.order.length ||
      !s.order.every((id) => idSet.has(id))
    ) {
      fail("order is not a permutation of ids", { ids: s.ids, order: s.order });
    }
    let pinnedSeen = false;
    for (const id of s.order) {
      const pinned = s.windows[id]?.alwaysOnTop === true;
      if (pinnedSeen && !pinned) fail("a normal window above an always-on-top one", s.order);
      pinnedSeen ||= pinned;
    }

    // Focus and gesture.
    if (s.activeId !== null) {
      const w = Object.hasOwn(s.windows, s.activeId) ? s.windows[s.activeId] : undefined;
      if (w === undefined || !w.open || w.stage === "minimized") {
        fail("activeId is not an open, non-minimized window", { activeId: s.activeId });
      }
    }
    if (s.gesture !== null) {
      const w = Object.hasOwn(s.windows, s.gesture.id) ? s.windows[s.gesture.id] : undefined;
      if (w === undefined || !w.open || w.stage === "minimized" || !w.placed) {
        fail("a gesture on a window that cannot have one", s.gesture);
      }
      const current = handle as { id: string } | null;
      if (current?.id !== s.gesture.id) fail("a gesture without a live handle");
    } else if (handle !== null) {
      // The store ended it (close, a stage action, tile...): the handle is stale from now on.
      staleHandles.push(handle);
      handle = null;
    }

    for (const line of ["x", "yLeft", "yRight"] as const) {
      const at = s.zoneSplit[line];
      if (!Number.isFinite(at) || at <= 0 || at >= 1)
        fail("a zone line outside the surface", s.zoneSplit);
    }

    for (const id of s.ids) {
      const w = s.windows[id];
      if (w === undefined) continue;
      if (!soundRect(w.rect)) fail("rect is not finite or has a negative size", { id, w });
      if (w.restoreRect !== null && !soundRect(w.restoreRect)) fail("bad restoreRect", { id, w });
      const live = m.getRect(id);
      if (live === undefined) fail("no live rectangle for a registered window", { id });
      if (!soundRect(live)) fail("live rect is not finite", { id, live });
      const resting = w.stage === "minimized" ? w.prevStage : w.stage;
      if (w.stage === "minimized" && w.prevStage === null) fail("minimized without prevStage", w);
      if (w.stage !== "minimized" && w.prevStage !== null) fail("prevStage when not minimized", w);
      if (resting === "snapped" && w.zone === null) fail("snapped without a zone", w);
      if (resting !== "snapped" && w.zone !== null) fail("a zone when not snapped", w);
      if (resting === "normal" && w.restoreRect !== null) fail("restoreRect on a normal window", w);

      const underGesture = s.gesture?.id === id;
      // A linked resize moves the live rectangles of every open snapped window, not only its own.
      const gestureWindow = s.gesture === null ? undefined : s.windows[s.gesture.id];
      const followsLine =
        s.gesture?.kind === "resize" &&
        gestureWindow?.stage === "snapped" &&
        w.open &&
        w.stage === "snapped";
      if (!underGesture && !followsLine && !isDeepStrictEqual(live, w.rect)) {
        fail("live rect differs from the snapshot outside a gesture", { id, live, w });
      }
      if (lastRect.has(id) && !isDeepStrictEqual(lastRect.get(id), live)) {
        fail("the last rectangle a listener got is not getRect", {
          id,
          last: lastRect.get(id),
          live,
        });
      }
      if (!w.placed || underGesture || !measured(s.bounds)) continue;
      if (w.stage === "maximized" && !isDeepStrictEqual(w.rect, { x: 0, y: 0, ...s.bounds })) {
        fail("a maximized window does not fill the bounds", { id, w, bounds: s.bounds });
      }
      if (w.stage === "snapped" && w.zone !== null) {
        if (!isDeepStrictEqual(w.rect, zoneRect(w.zone, s.bounds, s.zoneSplit)))
          fail("snapped off its zone", w);
      }
      const l = limits.get(id);
      if (w.stage !== "normal" || l === undefined) continue;
      const { rect } = w;
      if (rect.width < l.min.width - EPS || rect.height < l.min.height - EPS) {
        fail("a normal window below its minimum size", { id, rect, min: l.min, bounds: s.bounds });
      }
      if (l.ratio !== undefined && Math.abs(rect.width / rect.height - l.ratio) > 1e-6) {
        fail("aspect ratio not kept", { id, rect, ratio: l.ratio, bounds: s.bounds });
      }
      if (options.keepInBounds === "full") {
        const fits = rect.width <= s.bounds.width + EPS && rect.height <= s.bounds.height + EPS;
        const outside =
          rect.x < -EPS ||
          rect.y < -EPS ||
          rect.x + rect.width > s.bounds.width + EPS ||
          rect.y + rect.height > s.bounds.height + EPS;
        if (fits && outside) fail("a window outside the surface in full mode", { id, rect, s });
      } else {
        const gw = Math.min(grab.width, rect.width);
        const gh = Math.min(grab.height, rect.height);
        // Beyond about 1e15 a grab area of a few pixels is lost in the float: nothing to check.
        const real =
          s.bounds.width >= gw && s.bounds.height >= gh && rect.width < 1e12 && rect.height < 1e12;
        const lost =
          rect.x > s.bounds.width - gw + EPS ||
          rect.x + rect.width < gw - EPS ||
          rect.y < -EPS ||
          rect.y > Math.max(0, s.bounds.height - gh) + EPS;
        if (real && lost) fail("title bar out of reach", { id, rect, bounds: s.bounds, grab });
      }
    }

    // Open snapped windows meet at the lines, in the snapshot and while a linked resize moves them
    // on live rectangles: every window on the left ends where every window on the right begins,
    // and the quarters of a side share their line. A follower that was not redrawn breaks this.
    // The window under the gesture is left out: when the bounds change, it keeps its old rectangle
    // until the next frame, which is as it should be.
    if (measured(s.bounds)) {
      const holders = s.ids.flatMap((id) => {
        const w = s.windows[id];
        return w !== undefined &&
          w.placed &&
          w.open &&
          w.stage === "snapped" &&
          w.zone !== null &&
          s.gesture?.id !== id
          ? [{ id, zone: w.zone, rect: m.getRect(id) ?? w.rect }]
          : [];
      });
      for (const a of holders) {
        for (const b of holders) {
          if (
            a.zone.endsWith("left") &&
            b.zone.endsWith("right") &&
            a.rect.x + a.rect.width !== b.rect.x
          ) {
            fail("the left and right windows do not meet at the line", { a, b });
          }
          const sameSide = a.zone.startsWith("top-") && a.zone.slice(4) === b.zone.slice(7);
          if (sameSide && b.zone.startsWith("bottom-") && a.rect.y + a.rect.height !== b.rect.y) {
            fail("the quarters of a side do not meet at their line", { a, b });
          }
        }
      }
    }

    // Saving: always parseable, and the active window is saved when it has an entry.
    const layout = m.getLayout();
    if (parseLayout(layout, version) === null) fail("parseLayout(getLayout()) is null", layout);
    const savedActive =
      s.activeId !== null && Object.hasOwn(layout.windows, s.activeId) ? s.activeId : null;
    // With no active window, a layout's active window that is not registered yet may be waiting.
    const waiting =
      s.activeId === null &&
      layout.activeId !== null &&
      !Object.hasOwn(s.windows, layout.activeId) &&
      Object.hasOwn(layout.windows, layout.activeId);
    if (layout.activeId !== savedActive && !waiting) fail("getLayout().activeId", { layout, s });

    // Applying the layout just saved changes nothing (sampled, since it is itself an action).
    if (mode === "clean" && s.gesture === null && chance(0.1)) {
      events = [];
      log.push("setLayout(getLayout())");
      m.setLayout(layout);
      if (m.getSnapshot() !== s) {
        fail("setLayout(getLayout()) changed the snapshot", { before: s, after: m.getSnapshot() });
      }
      if (events.length > 0) fail("setLayout(getLayout()) notified", events);
    }
  }
}

// Fixed seeds keep the run deterministic; the counts keep it near a second and a half. A failure
// names its seed and lists every action, so it can be replayed by running that seed alone.
describe("store invariants over seeded random actions", () => {
  const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

  it("hold with plain callers", () => {
    for (const seed of SEEDS) run(seed, "clean", 300);
  });

  it("hold when listeners call actions", () => {
    for (const seed of SEEDS.slice(0, 30)) run(seed + 1000, "reentrant", 300);
  });
});

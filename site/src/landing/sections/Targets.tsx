import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useWindowManager, type DropTarget } from "react-floating-windows";
import { useMotionEnabled } from "../useMotionEnabled";
import { Mat, MatReset } from "../mat/Mat";
import type { WinSpec } from "../mat/types";
import { useIsPhone } from "../ui/hooks";

const THRESHOLD = 40;

/** The seven drop targets of the library, as the mat draws them (percent of the mat). */
type Target = {
  zone: DropTarget;
  label: string;
  cx: string;
  cy: string;
  style: Record<string, string>;
};

const TARGETS: Target[] = [
  {
    zone: "top-left",
    label: "Top left",
    cx: "0%",
    cy: "12%",
    style: { left: "0", top: "0", bottom: "75%", width: `${THRESHOLD}px` },
  },
  {
    zone: "left",
    label: "Left half",
    cx: "0%",
    cy: "50%",
    style: { left: "0", top: "25%", bottom: "25%", width: `${THRESHOLD}px` },
  },
  {
    zone: "bottom-left",
    label: "Bottom left",
    cx: "0%",
    cy: "88%",
    style: { left: "0", top: "75%", bottom: "0", width: `${THRESHOLD}px` },
  },
  {
    zone: "top-right",
    label: "Top right",
    cx: "100%",
    cy: "12%",
    style: { right: "0", top: "0", bottom: "75%", width: `${THRESHOLD}px` },
  },
  {
    zone: "right",
    label: "Right half",
    cx: "100%",
    cy: "50%",
    style: { right: "0", top: "25%", bottom: "25%", width: `${THRESHOLD}px` },
  },
  {
    zone: "bottom-right",
    label: "Bottom right",
    cx: "100%",
    cy: "88%",
    style: { right: "0", top: "75%", bottom: "0", width: `${THRESHOLD}px` },
  },
  {
    zone: "maximize",
    label: "Top edge: maximize",
    cx: "50%",
    cy: "0%",
    style: { left: `${THRESHOLD}px`, right: `${THRESHOLD}px`, top: "0", height: `${THRESHOLD}px` },
  },
];

const WINDOWS: WinSpec[] = [
  {
    id: "game-one",
    title: "Edges",
    tone: "yellow",
    place: { x: 180, y: 120, w: 260, h: 150 },
    phone: { x: 56, y: 130, w: 220, h: 130 },
    min: { w: 160, h: 100 },
    body: <p>Drag me until the pointer touches an outlined edge. Or throw me at one.</p>,
  },
  {
    id: "game-two",
    title: "Twin",
    tone: "red",
    place: { x: 520, y: 200, w: 240, h: 140 },
    phone: false,
    min: { w: 160, h: 100 },
    body: (
      <p className="content__small">Seven targets: two halves, four quarters and the top edge.</p>
    ),
  },
];

/** Watches the manager and reports each window that lands in a zone or is maximized. */
function Watcher({ onFound }: { onFound: (zone: DropTarget) => void }) {
  const store = useWindowManager();
  useEffect(() => {
    const read = () => {
      const state: Record<string, { stage: string; zone: string | null }> = {};
      for (const [id, win] of Object.entries(store.getSnapshot().windows))
        state[id] = { stage: win.stage, zone: win.zone };
      return state;
    };
    let previous = read();
    return store.subscribe(() => {
      const next = read();
      for (const [id, win] of Object.entries(next)) {
        const before = previous[id];
        if (
          win.stage === "snapped" &&
          win.zone !== null &&
          (before?.stage !== "snapped" || before.zone !== win.zone)
        ) {
          onFound(win.zone as DropTarget);
        } else if (win.stage === "maximized" && before?.stage !== "maximized") {
          onFound("maximize");
        }
      }
      previous = next;
    });
  }, [store, onFound]);
  return null;
}

export function Targets() {
  const motion = useMotionEnabled();
  const phone = useIsPhone();
  const [found, setFound] = useState<ReadonlySet<DropTarget>>(new Set());
  const [flash, setFlash] = useState<DropTarget | null>(null);
  const [last, setLast] = useState<DropTarget | null>(null);
  const flashTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const onFound = useCallback((zone: DropTarget) => {
    setFound((prev) => (prev.has(zone) ? prev : new Set(prev).add(zone)));
    setLast(zone);
    setFlash(zone);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 700);
  }, []);

  const done = found.size === TARGETS.length;
  const origin = TARGETS.find((target) => target.zone === last) ?? TARGETS[1]!;
  const windows = useMemo(() => WINDOWS, []);

  return (
    <div className="game">
      <Mat
        label="Snap targets play mat: drag or throw a window into each outlined edge"
        floor="blue"
        size="std"
        windows={windows}
        snap={{ zones: true, threshold: THRESHOLD }}
        settleSnap
        dataAttrs={{ "data-done": done ? "" : undefined }}
        floorChildren={
          <>
            <div
              className="sweep"
              aria-hidden="true"
              data-on={done ? "" : undefined}
              style={{ "--sweep-x": origin.cx, "--sweep-y": origin.cy } as CSSProperties}
            />
            {TARGETS.map((target) => (
              <div
                key={target.zone}
                className="target"
                aria-hidden="true"
                data-zone={target.zone}
                data-found={found.has(target.zone) ? "" : undefined}
                data-flash={flash === target.zone && motion ? "" : undefined}
                style={target.style}
              >
                <span className="target__label">{target.label}</span>
              </div>
            ))}
          </>
        }
        tools={
          <>
            <Watcher onFound={onFound} />
            <div className="score">
              <p className="score__count" role="status" aria-live="polite">
                zones found{" "}
                <span className="score__num" key={found.size}>
                  {found.size}/{TARGETS.length}
                </span>
              </p>
              <p className="score__done" data-show={done ? "" : undefined}>
                That is <code>{"snap={{ zones: true }}"}</code>.
              </p>
              <MatReset
                windows={windows}
                label={phone ? "Again" : "Play again"}
                onReset={() => {
                  setFound(new Set());
                  setLast(null);
                }}
              />
            </div>
          </>
        }
      />
    </div>
  );
}

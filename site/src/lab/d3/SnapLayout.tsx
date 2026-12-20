import { useEffect, useRef, useSyncExternalStore } from "react";
import { useWindowManager } from "react-floating-windows";
import { NUMBERS } from "../facts";
import { motionEnabled } from "../useMotionEnabled";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";

const STORAGE_KEY = "rfw-poster:desk";

/** The saved layout, as it will be written to storage, live. */
function LiveLayout() {
  const manager = useWindowManager();
  const text = useSyncExternalStore(
    manager.subscribe,
    () => {
      const layout = manager.getLayout();
      const windows: Record<string, unknown> = {};
      for (const [id, entry] of Object.entries(layout.windows)) windows[id] = entry;
      return JSON.stringify({ ...layout, windows }, null, 2);
    },
    () => "",
  );
  return (
    <pre className="snap__json" tabIndex={0} aria-label="The saved layout, as JSON">
      <code>{text}</code>
    </pre>
  );
}

/**
 * Motion 5: when a window lands in a zone the panel squashes (CSS, on its inner wrapper) and the
 * section's giant word flips its width from 50 to 150 in the same beat. Watching the frames'
 * attributes keeps this out of the library's way.
 */
function useSlam(section: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = section.current;
    if (!host) return;
    const observer = new MutationObserver((records) => {
      if (!motionEnabled()) return;
      for (const record of records) {
        const target = record.target as HTMLElement;
        if (!target.matches?.("[data-window]")) continue;
        const stage = target.dataset.stage;
        if (stage !== "snapped" && stage !== "maximized") continue;
        // On the section, so the giant line and its lens copies inside windows flip together.
        host.animate([{ "--wdth": 50 }, { "--wdth": 150 }] as Keyframe[], {
          duration: 420,
          easing: "cubic-bezier(0.2, 0.9, 0.1, 1)",
        });
        break;
      }
    });
    observer.observe(host, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-stage", "data-zone"],
    });
    return () => observer.disconnect();
  }, [section]);
}

export function SnapLayout() {
  const phone = usePhone();
  const section = useRef<HTMLElement>(null);
  useSlam(section);
  return (
    <Desk
      id="snap"
      field="ink"
      index={5}
      sectionRef={section}
      ariaLabelledBy="snap-title"
      snap={{ zones: true, edges: true, windows: true, grid: 20 }}
      persist={{ key: STORAGE_KEY }}
      windows={
        <>
          <PosterWindow
            id="snap-a"
            title="Drag to an edge"
            x={phone ? "6%" : "40%"}
            y={phone ? 56 : 110}
            w={phone ? "70%" : 340}
            h={phone ? 200 : 240}
            plate={<Giant word="Snap" copy />}
          >
            <div className="pw__sticker">
              <p>Drop it on an edge for a half, on a corner for a quarter, at the top for maximize.</p>
            </div>
          </PosterWindow>
          <PosterWindow
            id="snap-b"
            title="Saved desk"
            x={phone ? "22%" : "64%"}
            y={phone ? 56 : 290}
            w={phone ? "70%" : 300}
            h={phone ? 190 : 220}
            plate={<Giant word="Snap" copy />}
            defaultOpen={!phone}
          >
            <div className="pw__sticker">
              <p>Rearrange, then reload the page. The desk stays as you left it.</p>
            </div>
          </PosterWindow>
        </>
      }
    >
      <Giant word="Snap" />
      <div className="snap__grid">
        <div className="col">
          <h2 id="snap-title">Snap and layout</h2>
          <p>
            Snap zones, a {NUMBERS.snapThresholdPx} px threshold, a grid and flush edges between
            windows. The preview shows where a window will land before you let go.
          </p>
          <p>This desk is saved in local storage with one prop. The layout, live:</p>
          <button
            type="button"
            className="chip"
            onClick={() => {
              try {
                window.localStorage.removeItem(STORAGE_KEY);
              } catch {
                /* storage is not available */
              }
              window.location.reload();
            }}
          >
            Reset the desk
          </button>
        </div>
        <LiveLayout />
      </div>
    </Desk>
  );
}

import { useEffect, useState } from "react";
import { useWindowManager } from "react-floating-windows";
import { useMotionEnabled } from "../useMotionEnabled";

const KEY = "rfw-lab-d1-coach";

function seen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The first-visit cue: a hand-drawn arrow, drawn in, and "drag me". It leaves on the first drag
 * of any window and does not come back in this session. With reduced motion it is static text.
 */
export function CoachMark() {
  const store = useWindowManager();
  const motion = useMotionEnabled();
  const [gone, setGone] = useState(seen);

  useEffect(() => {
    if (gone) return;
    return store.subscribe(() => {
      if (store.getSnapshot().gesture === null) return;
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        // Not stored: the cue still leaves for this page view.
      }
      setGone(true);
    });
  }, [gone, store]);

  if (gone) return null;
  return (
    <div className="coach" data-motion={motion ? "on" : "off"} aria-hidden="true">
      {motion ? (
        <svg viewBox="0 0 120 56" width="120" height="56" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength="1" className="coach-line" d="M112 34C96 8 52 2 14 20" />
          <path pathLength="1" className="coach-head" d="M14 20l13-9M14 20l9 13" />
        </svg>
      ) : null}
      <span className="coach-text">drag me</span>
    </div>
  );
}

import { useEffect, useRef } from "react";
import { useMotionEnabled } from "../useMotionEnabled";

const PHRASES = [
  "Drag a window by its title bar or by any drag handle",
  "Resize from eight handles: four edges and four corners",
  "A snap preview that shows where the window will land",
  "Tile and cascade every window with one call",
  "F6 moves focus from window to window",
  "Save the layout to storage with one prop, restored before the first paint",
  "State on the DOM as data attributes: active, dragging, resizing, stage",
  "A framework-free core you can use without React",
  "No runtime dependencies",
];

const LOOP_MS = 40000;

function Row({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="marquee__row" aria-hidden={hidden ? "true" : undefined}>
      {PHRASES.map((phrase) => (
        <li key={phrase}>{phrase}</li>
      ))}
    </ul>
  );
}

/**
 * Motion 4: the one allowed loop. A track of two identical rows slides by exactly one row per
 * loop (transform only). It pauses on hover, off-screen and in a hidden tab, and for half a
 * second after a scroll its speed and direction follow the scroll.
 */
export function Marquee() {
  const motion = useMotionEnabled();
  const band = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!motion) return;
    const node = track.current;
    const host = band.current;
    if (!node || !host) return;
    const animation = node.animate(
      [{ transform: "translate3d(0,0,0)" }, { transform: "translate3d(-50%,0,0)" }],
      { duration: LOOP_MS, iterations: Infinity, easing: "linear" },
    );
    animation.currentTime = LOOP_MS * 4;
    animation.pause();

    let visible = false;
    let hovered = false;
    let focused = false;
    let raf = 0;
    let boost = 0;
    let boostUntil = 0;
    let lastY = window.scrollY;
    let lastT = performance.now();

    const rateAt = (now: number) => {
      const left = Math.max(0, boostUntil - now) / 500;
      return 1 + boost * left;
    };

    const tick = () => {
      raf = 0;
      const now = performance.now();
      animation.updatePlaybackRate(rateAt(now));
      const time = Number(animation.currentTime ?? 0);
      if (time < LOOP_MS) animation.currentTime = time + LOOP_MS * 4;
      if (running()) raf = requestAnimationFrame(tick);
    };
    const running = () => visible && !hovered && !focused && !document.hidden;
    const sync = () => {
      if (running()) {
        if (animation.playState !== "running") animation.play();
        if (!raf) raf = requestAnimationFrame(tick);
      } else {
        animation.pause();
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const onScroll = () => {
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      const velocity = ((window.scrollY - lastY) / dt) * 1000; // px per second
      lastY = window.scrollY;
      lastT = now;
      if (Math.abs(velocity) < 120) return;
      boost = Math.max(-9, Math.min(9, velocity / 260));
      boostUntil = now + 500;
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting === true;
        sync();
      },
      { threshold: 0 },
    );
    io.observe(host);
    const enter = () => {
      hovered = true;
      sync();
    };
    const leave = () => {
      hovered = false;
      sync();
    };
    const focusIn = () => {
      focused = true;
      sync();
    };
    const focusOut = () => {
      focused = false;
      sync();
    };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("focusin", focusIn);
    host.addEventListener("focusout", focusOut);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("focusin", focusIn);
      host.removeEventListener("focusout", focusOut);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
      animation.cancel();
    };
  }, [motion]);

  if (!motion) {
    return (
      <div className="marquee marquee--static" role="region" aria-label="What it does, in short">
        <Row />
      </div>
    );
  }
  return (
    <div ref={band} className="marquee" role="region" aria-label="What it does, in short">
      <div ref={track} className="marquee__track">
        <Row />
        <Row hidden />
      </div>
    </div>
  );
}

import { gsap } from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { SplitText } from "gsap/SplitText";
import { motionEnabled } from "../useMotionEnabled";

gsap.registerPlugin(DrawSVGPlugin, SplitText);

type Targets = {
  hero: HTMLElement;
  frame: SVGRectElement | null;
  grid: HTMLElement | null;
  headline: HTMLElement | null;
  logLines: HTMLElement[];
};

/**
 * The sheet compiles: grid, frame drawn around the viewport, four log lines typed, the headline
 * settling, then the plates placed (the placing itself is CSS, switched on by data-phase).
 * About 1.3 s; any interaction skips to the final state. Returns a cleanup.
 */
export function runCompile({ hero, frame, grid, headline, logLines }: Targets): () => void {
  if (!motionEnabled()) {
    hero.dataset.phase = "done";
    return () => {};
  }

  hero.dataset.phase = "pre";
  let split: SplitText | null = null;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    hero.dataset.phase = "done";
    split?.revert();
    split = null;
    gsap.set([grid, frame, headline, ...logLines].filter(Boolean), { clearProps: "all" });
    removeSkip();
  };

  const tl = gsap.timeline({ defaults: { ease: "power2.out" }, onComplete: finish });

  if (grid) tl.fromTo(grid, { opacity: 0 }, { opacity: 1, duration: 0.45 }, 0);
  if (frame) tl.fromTo(frame, { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.85, ease: "power2.inOut" }, 0.05);

  logLines.forEach((line, index) => {
    const chars = line.textContent?.length ?? 8;
    tl.fromTo(
      line,
      { clipPath: "inset(0 100% 0 0)" },
      { clipPath: "inset(0 0% 0 0)", duration: 0.12 + chars * 0.006, ease: `steps(${chars})` },
      0.12 + index * 0.14,
    );
  });

  if (headline) {
    tl.add(() => {
      if (finished) return;
      split = SplitText.create(headline, { type: "lines", mask: "lines", linesClass: "hl-line" });
      hero.dataset.phase = "headline";
      gsap.from(split.lines, { yPercent: 105, duration: 0.55, stagger: 0.08, ease: "power3.out" });
    }, 0.45);
  }

  tl.add(() => {
    if (!finished) hero.dataset.phase = "placing";
  }, 0.65);

  // let the placing finish before the phase is cleared
  tl.to({}, { duration: 0.1 }, 1.45);

  const skip = () => {
    tl.kill();
    finish();
  };
  const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
  const removeSkip = () => events.forEach((event) => window.removeEventListener(event, skip));
  events.forEach((event) => window.addEventListener(event, skip, { passive: true, once: true }));

  return () => {
    tl.kill();
    removeSkip();
    split?.revert();
  };
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { INSTALL, LICENSE, NAME, NUMBERS, TAGLINES } from "../facts";
import { motionEnabled } from "../useMotionEnabled";
import { CopyButton } from "./CopyButton";
import { Desk } from "./Desk";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";

gsap.registerPlugin(SplitText);

const LINES = ["react", "floating", "windows"] as const;

/**
 * Motion 2: on load the letters of the name fall into place from scattered rotations and
 * offsets (about 1.2 s), then the first window slides in from the right edge and stops over the
 * last word. Any interaction skips to the end.
 */
function useAssemble(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!motionEnabled()) return;
    const host = root.current;
    if (!host) return;
    const lines = host.querySelectorAll<HTMLElement>(".hero__line");
    const splits: SplitText[] = [];
    // When the letters have landed the split is undone, so the line is plain text again and is
    // registered to the pixel with its lens copy inside the windows (kerning is back).
    const timeline = gsap.timeline({ onComplete: () => splits.forEach((split) => split.revert()) });
    lines.forEach((line, row) => {
      const split = SplitText.create(line, { type: "chars", charsClass: "hero__char" });
      splits.push(split);
      timeline.from(
        split.chars,
        {
          x: () => gsap.utils.random(-160, 160),
          y: () => gsap.utils.random(-340, -90),
          rotation: () => gsap.utils.random(-110, 110),
          opacity: 0,
          duration: 0.62,
          ease: "power4.out",
          stagger: 0.025,
        },
        row * 0.12,
      );
    });
    const skip = () => {
      timeline.progress(1);
      host.dataset.skip = "";
    };
    host.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      host.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      timeline.kill();
      splits.forEach((split) => split.revert());
    };
  }, [root]);
}

/** The name again, for the inside of a window: same lines, same font axis, in the window's colours. */
function HeroCopy() {
  return (
    <div className="hero__title hero__title--copy" aria-hidden="true">
      {LINES.map((line) => (
        <span key={line} className="hero__line" data-word={line}>
          {line}
        </span>
      ))}
    </div>
  );
}

/** The copy sits where the title sits: its offset in the stage is published as --ty. */
function useTitleOffset(root: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const host = root.current;
    const stage = host?.querySelector<HTMLElement>(".stage");
    const title = host?.querySelector<HTMLElement>(".hero__title:not(.hero__title--copy)");
    if (!stage || !title) return;
    const measure = () => stage.style.setProperty("--ty", `${title.offsetTop}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(title);
    return () => observer.disconnect();
  }, [root]);
}

export function Hero() {
  const phone = usePhone();
  const section = useRef<HTMLElement>(null);
  const [touched, setTouched] = useState(false);
  useAssemble(section);
  useTitleOffset(section);

  useEffect(() => {
    const host = section.current;
    if (!host) return;
    const first = () => setTouched(true);
    host.addEventListener("pointerdown", first, { once: true });
    host.addEventListener("keydown", first, { once: true });
    return () => {
      host.removeEventListener("pointerdown", first);
      host.removeEventListener("keydown", first);
    };
  }, []);

  return (
    <Desk
      id="top"
      field="acid"
      index={1}
      breathe={false}
      className="hero"
      sectionRef={section}
      snap={{ zones: true, edges: true, windows: true }}
      ariaLabelledBy="hero-title"
      windows={
        <>
          <PosterWindow
            id="hero-drag"
            title="Drag me"
            x={phone ? "8%" : "46%"}
            y={phone ? 215 : "38%"}
            w={phone ? "84%" : 440}
            h={phone ? 170 : 270}
            minW={220}
            className="pw--hero"
            plate={<HeroCopy />}
          >
            <div className="pw__sticker">
              <h3>A real window</h3>
              <p>Drag it by this title bar, resize it from any edge, or drop it on an edge to snap it.</p>
            </div>
          </PosterWindow>
          <PosterWindow
            id="hero-two"
            title="Resize me"
            x={phone ? "14%" : "74%"}
            y={phone ? "30%" : "10%"}
            w={phone ? "70%" : 260}
            h={phone ? 150 : 180}
            minW={200}
            defaultOpen={!phone}
            className="pw--alt"
            plate={<HeroCopy />}
          >
            <div className="pw__sticker">
              <p>Eight handles: four edges, four corners.</p>
            </div>
          </PosterWindow>
        </>
      }
    >
      <div className="hero__top">
        <span>
          {LICENSE} licence
          <i aria-hidden="true" />
          {NUMBERS.reactVersions}
        </span>
      </div>
      <h1 id="hero-title" className="hero__title" aria-label={NAME}>
        {LINES.map((line) => (
          <span key={line} className="hero__line" data-word={line} aria-hidden="true">
            {line}
          </span>
        ))}
      </h1>
      <div className="hero__foot">
        <div className="col hero__col">
          <p className="hero__tag">{TAGLINES[0]}</p>
          <div className="install" id="install">
            <code>{INSTALL}</code>
            <CopyButton text={INSTALL} />
          </div>
        </div>
        <p
          className="cue"
          hidden={touched}
        >
          <svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true" focusable="false">
            <path d="M2 12h34M26 3l10 9-10 9" fill="none" stroke="currentColor" strokeWidth="3" />
          </svg>
          Drag the blue panel
        </p>
      </div>
    </Desk>
  );
}

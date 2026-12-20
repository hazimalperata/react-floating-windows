import { useEffect, useRef } from "react";
import { WindowManager } from "react-floating-windows";
import { LICENSE, NUMBERS, TAGLINES } from "../facts";
import { Install } from "./Install";
import { Plate } from "./Plate";
import { Crosshair } from "./Crosshair";
import { runCompile } from "./intro";
import { motionEnabled } from "../useMotionEnabled";

export const PHONE = typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;

const LOG = [
  `> ${NUMBERS.parts} parts, ${NUMBERS.hooks} hooks`,
  `> ${NUMBERS.runtimeDependencies} runtime dependencies`,
  "> react 18 and 19",
  "> ready",
];

export function Hero({ frame, grid }: { frame: React.RefObject<SVGRectElement | null>; grid: React.RefObject<HTMLDivElement | null> }) {
  const hero = useRef<HTMLElement>(null);
  const headline = useRef<HTMLHeadingElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const desk = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = hero.current;
    if (!node) return;
    const lines = Array.from(log.current?.querySelectorAll<HTMLElement>("li > span") ?? []);
    const stop = runCompile({
      hero: node,
      frame: frame.current,
      grid: grid.current,
      headline: headline.current,
      logLines: lines,
    });
    const touched = () => {
      document.documentElement.dataset.touched = "1";
    };
    window.addEventListener("pointerdown", touched, { once: true });
    window.addEventListener("keydown", touched, { once: true });
    return () => {
      stop();
      window.removeEventListener("pointerdown", touched);
      window.removeEventListener("keydown", touched);
    };
  }, [frame, grid]);

  const cue = (
    <span className="cue" aria-hidden="true">
      <i />
      Drag the title bar
    </span>
  );

  return (
    <section
      id="a-01"
      className="hero"
      ref={hero}
      data-phase={motionEnabled() ? "pre" : "done"}
      aria-labelledby="hero-title"
    >
      <div className="hero__text">
        <ol className="hero__log mono" ref={log} aria-label="Summary">
          {LOG.map((line) => (
            <li key={line}>
              <span>{line}</span>
            </li>
          ))}
        </ol>
        <h1 id="hero-title" className="hero__h1" ref={headline}>
          {TAGLINES[1].replace(/\.$/, "")}.
        </h1>
        <p className="hero__sub">{TAGLINES[3]}</p>
        <Install className="hero__install" />
        <p className="hero__hint mono">
          Every plate on this sheet is a live window. Resize from any edge or corner.
        </p>
      </div>

      <div className="hero__desk" ref={desk}>
        <WindowManager.Root snap={{ edges: true, windows: true, grid: 8, zones: false }}>
          <WindowManager.Boundary className="hero__boundary" />
          {PHONE ? (
            <>
              <Plate id="notes" title="Notes" x={16} y={24} w={226} h={150} minW={170} minH={100} order={0} extra={cue}>
                <p>Drag me by the title bar.</p>
              </Plate>
              <Plate id="files" title="Files" x={110} y={200} w={236} h={150} minW={170} minH={100} order={1}>
                <ul>
                  <li>report.pdf</li>
                  <li>photo.png</li>
                  <li>todo.txt</li>
                </ul>
              </Plate>
            </>
          ) : (
            <>
              <Plate id="notes" title="Notes" x={800} y={96} w={330} h={200} order={0} extra={cue}>
                <p>Drag me by the title bar. Resize from any edge or corner.</p>
                <p>The lines around this plate are measuring it live.</p>
              </Plate>
              <Plate id="files" title="Files" x={1000} y={352} w={320} h={216} order={1}>
                <ul>
                  <li>report.pdf</li>
                  <li>photo.png</li>
                  <li>todo.txt</li>
                  <li>notes.md</li>
                </ul>
              </Plate>
              <Plate id="tasks" title="Tasks" x={680} y={416} w={264} h={176} order={2}>
                <ul>
                  <li>Try the keyboard</li>
                  <li>Resize from a corner</li>
                  <li>Drag one over another</li>
                </ul>
              </Plate>
            </>
          )}
        </WindowManager.Root>
        <Crosshair target={desk} />
      </div>
      <div className="hero__phonebar mono" aria-hidden="true">
        <span>Sheet 1 of 8</span>
        <span>Scale 1:1</span>
        <span>{LICENSE}</span>
      </div>
    </section>
  );
}

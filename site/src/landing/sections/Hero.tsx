import { useCallback, useState } from "react";
import { INSTALL, TAGLINES } from "../facts";
import { DOCS_HREF } from "../links";
import { Mat, MatReset } from "../mat/Mat";
import { Shape } from "../mat/Shape";
import type { WinSpec } from "../mat/types";
import { ArrowDownLeft } from "../ui/icons";
import { CopyPill } from "../ui/CopyPill";

const WINDOWS: WinSpec[] = [
  {
    id: "hero-throw",
    title: "Throw me",
    tone: "red",
    place: { x: 70, y: 64, w: 300, h: 200 },
    phone: { x: 14, y: 16, w: 250, h: 156 },
    body: (
      <>
        <p>Grab the title bar. Let go while you are still moving.</p>
        <p className="content__small">It keeps going, slows down and bounces off the edges.</p>
      </>
    ),
  },
  {
    id: "hero-resize",
    title: "Resize me",
    tone: "blue",
    place: { x: 470, y: 230, w: 330, h: 210 },
    phone: { x: 70, y: 236, w: 270, h: 150 },
    body: (
      <>
        <p>Pull any edge or corner.</p>
        <p className="content__small">Eight handles: four edges and four corners.</p>
      </>
    ),
  },
];

export function Hero() {
  const [cue, setCue] = useState(true);
  const dismiss = useCallback(() => setCue(false), []);

  return (
    <header className="hero">
      <div className="hero__text">
        <h1 className="hero__title">
          <span>Floating </span>
          <span className="hero__block">windows</span>
          <br />
          <span>you style yourself.</span>
        </h1>
        <div className="hero__row">
          <p className="hero__lede">{TAGLINES[3]}</p>
          <CopyPill text={INSTALL} />
          <a className="chunky-link chunky-link--red" href={DOCS_HREF}>
            Read the docs
          </a>
        </div>
      </div>

      <Mat
        label="Hero play mat with two live windows"
        floor="yellow"
        size="hero"
        windows={WINDOWS}
        snap={{ zones: true }}
        withField
        onFirstInteraction={dismiss}
        className="hero__mat"
        floorChildren={
          <>
            <Shape kind="circle" color="blue" left="66%" top="8%" size="22%" />
            <Shape kind="square" color="red" left="38%" top="58%" size="14%" rotate={14} />
            <Shape kind="ring" color="paper" left="84%" top="58%" size="13%" />
            <Shape kind="half" color="ink" left="8%" top="78%" size="14%" />
            <div className="floor-dots" aria-hidden="true" />
            <div className="floor-quarter" aria-hidden="true" />
          </>
        }
        tools={
          <>
            {cue ? (
              <div className="cue" aria-hidden="true">
                <span className="cue__label">Throw one.</span>
                <ArrowDownLeft />
              </div>
            ) : null}
            <div className="mat-tools">
              <p className="honest-throw">
                The throw is a short loop of this page&rsquo;s own code, built on{" "}
                <code>moveTo</code> and <code>onRectChange</code>. The windows, focus, snapping and
                keyboard are the library.
              </p>
              <MatReset windows={WINDOWS} />
            </div>
          </>
        }
      />
    </header>
  );
}

import { useMemo } from "react";
import { HONEST, INSTALL, LICENSE, LINKS } from "../facts";
import { DOCS_HREF, EXAMPLES_HREF } from "../links";
import { Mat } from "../mat/Mat";
import { Shape } from "../mat/Shape";
import type { WinSpec } from "../mat/types";
import { CopyPill } from "../ui/CopyPill";

export function Close() {
  const windows = useMemo<WinSpec[]>(
    () => [
      {
        id: "close-install",
        title: INSTALL,
        tone: "yellow",
        place: { x: 90, y: 70, w: 520, h: 170 },
        phone: { x: 12, y: 60, w: 310, h: 170 },
        min: { w: 240, h: 130 },
        frameClass: "window--wrap",
        body: (
          <>
            <p>Copy it, or throw this window.</p>
            <CopyPill text={INSTALL} variant="solo" />
          </>
        ),
      },
    ],
    [],
  );

  return (
    <section className="section section--close" id="install" aria-labelledby="close-title">
      <div className="section__head">
        <p className="kicker kicker--yellow">Get it</p>
        <h2 id="close-title" className="section__title">
          Take it home.
        </h2>
        <p className="section__lede">
          The install command is the title of a window. Throw it if you like.
        </p>
      </div>
      <Mat
        label="Install command as a live window"
        floor="blue"
        size="short"
        windows={windows}
        snap={{ zones: true }}
        withField
        floorChildren={
          <>
            <Shape kind="circle" color="paper" left="68%" top="14%" size="20%" />
            <Shape kind="square" color="red" left="84%" top="56%" size="11%" rotate={-12} />
            <Shape kind="half" color="ink" left="50%" top="76%" size="12%" />
          </>
        }
      />
      <div className="closing">
        <div className="closing__links">
          <a className="chunky-link chunky-link--blue" href={DOCS_HREF}>
            Read the docs
          </a>
          <a className="chunky-link" href={EXAMPLES_HREF}>
            Examples
          </a>
          <a
            className="chunky-link chunky-link--red"
            href={LINKS.github}
            target="_blank"
            rel="noreferrer"
          >
            GitHub<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a
            className="chunky-link chunky-link--yellow"
            href={LINKS.npm}
            target="_blank"
            rel="noreferrer"
          >
            npm<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p className="closing__license">{LICENSE} licence</p>
        </div>
        <div className="closing__notes">
          <h3>Plainly</h3>
          <ul>
            {HONEST.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

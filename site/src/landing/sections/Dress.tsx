import { useMemo, useState } from "react";
import { CSS_VARIABLES, DATA_ATTRIBUTES } from "../facts";
import { Mat } from "../mat/Mat";
import type { WinSpec } from "../mat/types";
import { Code } from "../ui/Code";
import { squash } from "../physics/squash";
import { SKINS, SKIN_ORDER, type SkinId } from "./skins";

const WINDOWS: WinSpec[] = [
  {
    id: "dress-one",
    title: "Same window",
    tone: "paper",
    place: { x: 60, y: 50, w: 340, h: 230 },
    phone: { x: 24, y: 40, w: 310, h: 220 },
    body: (
      <>
        <p>One window, three outfits.</p>
        <p className="content__small">
          The library ships no styles. Everything you see here is CSS written against its data
          attributes.
        </p>
      </>
    ),
  },
];

export function Dress() {
  const [skin, setSkin] = useState<SkinId>("blocks");
  const windows = useMemo(() => WINDOWS, []);

  return (
    <section className="section" id="style" aria-labelledby="style-title">
      <style>{SKIN_ORDER.map((id) => SKINS[id].css).join("\n")}</style>
      <div className="section__head">
        <p className="kicker kicker--blue">Style it yourself</p>
        <h2 id="style-title" className="section__title">
          Dress-up.
        </h2>
        <p className="section__lede">
          Pick a skin. The window is the same one, running live. Drag it first if you like.
        </p>
      </div>

      <div className="dress">
        <div className="dress__mat">
          <Mat
            label="Dress-up play mat with one live window"
            floor="skin"
            windows={windows}
            snap={{ zones: true }}
            dataAttrs={{ "data-skin": skin }}
          />
          <p className="hooks">
            <span className="hooks__label">What the library gives you to write against</span>
            {DATA_ATTRIBUTES.map((name) => (
              <code key={name}>{name}</code>
            ))}
            {CSS_VARIABLES.map((name) => (
              <code key={name}>{name}</code>
            ))}
          </p>
        </div>

        <div className="dress__side">
          <div className="swatches" role="group" aria-label="Skin">
            {SKIN_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className={`swatch swatch--${id}`}
                aria-pressed={skin === id}
                onClick={() => {
                  setSkin(id);
                  requestAnimationFrame(() =>
                    squash(document.querySelector('[data-window="dress-one"] .squash'), 0, 1, 0.06),
                  );
                }}
              >
                <span className="swatch__art" aria-hidden="true" />
                <span className="swatch__name">{SKINS[id].name}</span>
                <span className="swatch__note">{SKINS[id].note}</span>
              </button>
            ))}
          </div>

          <div className="sticker" tabIndex={-1}>
            <p className="sticker__label">
              CSS of the <strong>{SKINS[skin].name}</strong> skin
            </p>
            <Code
              code={SKINS[skin].css}
              label={`CSS of the ${SKINS[skin].name} skin`}
              className="code--sticker"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

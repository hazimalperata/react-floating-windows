import { useState } from "react";
import { Window, type ResizeDirection } from "react-floating-windows";
import { CSS_VARIABLES, DATA_ATTRIBUTES } from "../facts";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { SKIN_ALL_CSS, SKIN_CSS, SKIN_NAMES, type SkinName } from "./skins";
import { usePhone } from "./useMedia";

const DIRECTIONS: ResizeDirection[] = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

/** The one window that changes finish. Its look is only the CSS shown beside it. */
function SkinWindow({ skin, phone }: { skin: SkinName; phone: boolean }) {
  return (
    <Window.Root
      id="skin"
      title="One window"
      defaultOpen
      defaultPosition={{ x: phone ? "6%" : "58%", y: phone ? 56 : 60 }}
      defaultSize={{ width: phone ? "88%" : 420, height: phone ? 260 : 300 }}
      minSize={{ width: 220, height: 150 }}
    >
      <Window.Frame className="skin" data-skin={skin}>
        <Window.TitleBar className="skin__bar">
          <Window.Title className="skin__title">One window</Window.Title>
          <Window.Maximize className="skin__btn">
            <Icon path="M2.5 2.5h7v7h-7z" />
          </Window.Maximize>
          <Window.Close className="skin__btn">
            <Icon path="M2.5 2.5l7 7M9.5 2.5l-7 7" />
          </Window.Close>
        </Window.TitleBar>
        <div className="skin__body">
          <div className="pw__sticker">
            <h3>{SKIN_NAMES.find((entry) => entry.id === skin)?.label}</h3>
            <p>
              Same parts, same behaviour. Only the CSS changed. Drag or resize this window and
              watch its attributes drive the finish.
            </p>
          </div>
        </div>
        {DIRECTIONS.map((direction) => (
          <Window.ResizeHandle key={direction} direction={direction} />
        ))}
      </Window.Frame>
    </Window.Root>
  );
}

export function StyleIt() {
  const phone = usePhone();
  const [skin, setSkin] = useState<SkinName>("flat");
  const plate = <Giant word="No mouse" copy />;
  return (
    <Desk
      id="style"
      field="tomato"
      index={3}
      ariaLabelledBy="style-title"
      snap={{ edges: true, windows: true }}
      windows={
        <>
          <style>{SKIN_ALL_CSS}</style>
          <SkinWindow skin={skin} phone={phone} />
          <PosterWindow
            id="style-mask"
            title="Next field"
            x={phone ? "30%" : "24%"}
            y={phone ? 56 : 40}
            w={phone ? "60%" : 300}
            h={phone ? 170 : 220}
            defaultOpen={!phone}
            plate={plate}
            plateBg="var(--paper)"
            plateFg="var(--ink)"
          >
            <div className="pw__sticker">
              <p>A window onto the next colour.</p>
            </div>
          </PosterWindow>
        </>
      }
    >
      <Giant word="Yours" />
      <div className="style__grid">
        <div className="col">
          <h2 id="style-title">Style it yourself</h2>
          <p>
            The library ships no stylesheet and no class names. State arrives as data attributes,
            and the live rectangle as CSS variables. Pick a finish.
          </p>
          <div className="finishes" role="group" aria-label="Finish">
            {SKIN_NAMES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="finish"
                aria-pressed={skin === entry.id}
                onClick={() => setSkin(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <p className="style__hooks">
            Hooks: {DATA_ATTRIBUTES.slice(0, 5).join(", ")}; {CSS_VARIABLES.slice(0, 2).join(", ")}
            .
          </p>
        </div>
        <pre className="style__css" tabIndex={0} aria-label={`CSS of the ${skin} finish`}>
          <code>{SKIN_CSS[skin]}</code>
        </pre>
      </div>
    </Desk>
  );
}

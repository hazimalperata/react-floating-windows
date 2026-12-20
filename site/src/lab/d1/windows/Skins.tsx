import { useMemo, useState } from "react";
import { Window, WindowManager } from "react-floating-windows";
import { CSS_VARIABLES, DATA_ATTRIBUTES } from "../../facts";
import { CodeBlock } from "../Code";
import { CONTROL_PATHS, ControlIcon } from "../Icons";
import skinsCss from "../css/skins.css?raw";

const SKINS = [
  { id: "paper", label: "Paper" },
  { id: "terminal", label: "Terminal" },
  { id: "soft", label: "Soft" },
] as const;

type SkinId = (typeof SKINS)[number]["id"];

/** The CSS of each skin, cut from the very file that styles the demo window. */
function skinSources(): Record<SkinId, string> {
  const parts = skinsCss.split(/\/\* @skin (\w+) \*\/\n/);
  const result: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 2) {
    result[parts[i] ?? ""] = (parts[i + 1] ?? "").trim();
  }
  return result as Record<SkinId, string>;
}

/** One live window, three skins: only the CSS changes. */
export function Skins() {
  const [skin, setSkin] = useState<SkinId>("paper");
  const sources = useMemo(skinSources, []);

  return (
    <div className="skins">
      <div className="skins-left">
        <h2 className="sec-h">Style it yourself</h2>
        <p className="lede">The library ships no styles. This window is the same live window in three skins.</p>
        <div className="skin-switch" role="group" aria-label="Skin">
          {SKINS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip-btn"
              aria-pressed={skin === item.id}
              onClick={() => setSkin(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="stage" data-skin={skin}>
          <WindowManager.Root snap={{ edges: true }}>
            <WindowManager.Boundary className="stage-desk" />
            <Window.Root
              id="skin-demo"
              title="Notes"
              defaultOpen
              defaultPosition={{ x: 22, y: 18 }}
              defaultSize={{ width: 240, height: 170 }}
              minSize={{ width: 170, height: 120 }}
            >
              <Window.Frame className="window">
                <Window.TitleBar className="titlebar">
                  <Window.Title className="title">Notes</Window.Title>
                  <Window.Minimize className="btn">
                    <ControlIcon path={CONTROL_PATHS.minimize} />
                  </Window.Minimize>
                  <Window.Maximize className="btn">
                    <ControlIcon path={CONTROL_PATHS.maximize} />
                  </Window.Maximize>
                </Window.TitleBar>
                <p className="body">Drag, resize and focus it. The behaviour stays; the look is the skin.</p>
                <Window.ResizeHandle direction="bottom-right" />
                <Window.ResizeHandle direction="right" />
                <Window.ResizeHandle direction="bottom" />
              </Window.Frame>
            </Window.Root>
          </WindowManager.Root>
        </div>
      </div>

      <div className="skins-right">
        <p className="code-cap">
          CSS of the <strong>{SKINS.find((item) => item.id === skin)?.label}</strong> skin
        </p>
        <CodeBlock code={sources[skin]} label={`CSS of the ${skin} skin`} />
        <p className="hooks-cap">State the library puts on the DOM</p>
        <ul className="tags">
          {DATA_ATTRIBUTES.map((item) => (
            <li key={item}>
              <code>{item}</code>
            </li>
          ))}
        </ul>
        <p className="hooks-cap">The live rectangle</p>
        <ul className="tags">
          {CSS_VARIABLES.map((item) => (
            <li key={item}>
              <code>{item}</code>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

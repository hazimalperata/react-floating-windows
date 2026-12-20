import { INSTALL } from "../facts";
import { Controls } from "./Controls";
import { CopyButton } from "./Copy";
import { Editor, plainText } from "./Editor";
import type { CodeFile, Ctl } from "./files";
import { InstallView } from "./InstallView";
import { KEY_CHIPS, type SectionDef, type Stores } from "./sections";
import { SKINS } from "./skins";

export type PanelState = {
  mode: "stage" | "doc";
  animate: boolean;
  step: number;
  ctl: Ctl;
  sub: string;
  file: CodeFile | null;
  focusKey: string | null;
  stores: Stores;
  onCtl: (patch: Partial<Ctl>, focus: string) => void;
  onSub: (sub: string) => void;
  onFocus: (key: string) => void;
  onRunCore: () => void;
  intro: boolean;
  onIntroLine: (key: string) => void;
  onIntroDone: () => void;
};

const SUBTABS: Partial<Record<SectionDef["id"], { id: string; name: string }[]>> = {
  styles: SKINS.map((skin) => ({ id: skin.id, name: skin.file })),
  layout: [
    { id: "tsx", name: "layout.tsx" },
    { id: "json", name: "layout.json" },
  ],
  taskbar: [
    { id: "taskbar", name: "taskbar.tsx" },
    { id: "core", name: "core.ts" },
  ],
};

function focusTitleBar() {
  const bar = document.querySelector<HTMLElement>('.desk-shell[data-tag="a"] [data-window="notes"] .tb');
  bar?.focus();
}

function Install({ compact }: { compact: boolean }) {
  return (
    <div className={compact ? "install-chip" : "install-chip install-chip-hero"}>
      <span className="prompt" aria-hidden="true">
        $
      </span>
      <code>{INSTALL}</code>
      <CopyButton text={() => INSTALL} label="Copy" />
    </div>
  );
}

export function SectionPanel({ def, state }: { def: SectionDef; state: PanelState }) {
  const { mode, step, file, sub } = state;
  const stage = mode === "stage";
  const tabs = SUBTABS[def.id];
  // The pinned layout has one hidden h1 for the page; the stacked layout makes the hero heading the h1.
  const Heading = def.id === "hero" && !stage ? "h1" : "h2";
  const current = def.steps[Math.min(step, def.steps.length - 1)];
  const hasCaptions = def.steps.some((s) => s.caption !== "");

  return (
    <section className="panel" data-section={def.id} data-track={stage ? undefined : def.id} aria-labelledby={`h-${def.id}`}>
      <div className="panel-head">
        <Heading id={`h-${def.id}`} className={def.id === "hero" ? "display display-hero" : "display"}>
          {def.title}
        </Heading>
        {def.lede ? <p className="lede">{def.lede}</p> : null}
        {def.id === "hero" ? <Install compact={false} /> : null}
        {hasCaptions ? (
          stage ? (
            <div className="caption" key={step}>
              <span className="caption-mark" aria-hidden="true">
                //
              </span>{" "}
              {current?.caption}
            </div>
          ) : (
            <ul className="captions">
              {def.steps.map((s, index) =>
                s.caption === "" ? null : (
                  <li key={index}>
                    <span className="caption-mark" aria-hidden="true">
                      //
                    </span>{" "}
                    {s.caption}
                  </li>
                ),
              )}
            </ul>
          )
        ) : null}
      </div>

      {def.id === "capabilities" ? (
        <div className="runs" role="group" aria-label="Run a call">
          {(
            [
              ["Tile", "tile", () => state.stores.a?.tile(8)],
              ["Cascade", "cascade", () => state.stores.a?.cascade()],
              ["Snap files left", "snap-left", () => state.stores.a?.snap("files", "left")],
              ["Snap tasks right", "snap-right", () => state.stores.a?.snap("tasks", "right")],
            ] as const
          ).map(([label, key, run]) => (
            <button
              key={key}
              type="button"
              className="run"
              onClick={() => {
                run();
                state.onFocus(key);
              }}
            >
              <span aria-hidden="true">&#9656;</span> {label}
            </button>
          ))}
        </div>
      ) : null}

      {def.id === "keyboard" ? (
        <div className="keys">
          <ul className="chips" aria-label="Keys">
            {KEY_CHIPS.map((row) => (
              <li key={row.does}>
                <span className="chip-keys">
                  {row.keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </span>
                <span className="chip-does">{row.does}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="run" onClick={focusTitleBar}>
            <span aria-hidden="true">&#9656;</span> Focus the Notes title bar
          </button>
        </div>
      ) : null}

      {def.id === "layout" ? (
        <div className="runs">
          <button type="button" className="run" onClick={() => window.location.reload()}>
            <span aria-hidden="true">&#8635;</span> Reload the page
          </button>
        </div>
      ) : null}

      {def.id === "install" ? (
        <InstallView fixed={stage} />
      ) : file ? (
        <>
          <div className="editor-bar">
            {tabs ? (
              <div className="subtabs" role="group" aria-label="Files">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className="subtab"
                    aria-pressed={sub === tab.id}
                    onClick={() => state.onSub(tab.id)}
                  >
                    {tab.name}
                  </button>
                ))}
              </div>
            ) : (
              <span className="filename">{file.name}</span>
            )}
            {def.id === "taskbar" && sub === "core" ? (
              <button type="button" className="run run-small" onClick={state.onRunCore}>
                <span aria-hidden="true">&#9656;</span> Run
              </button>
            ) : null}
            <CopyButton text={() => plainText(file.lines)} label="Copy" />
          </div>
          <Editor
            file={file}
            focusKey={state.focusKey}
            animate={state.animate}
            fixed={stage}
            label={`${file.name}, read-only`}
            intro={def.id === "hero" && state.intro}
            onLine={state.onIntroLine}
            onIntroDone={state.onIntroDone}
          />
        </>
      ) : null}

      {def.controls.length > 0 ? <Controls show={def.controls} ctl={state.ctl} onChange={state.onCtl} /> : null}
    </section>
  );
}

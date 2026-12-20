import { useRef, useState, type KeyboardEvent } from "react";
import { SNIPPETS } from "../../facts";
import { CodeBlock } from "../Code";

const TABS = [
  { id: "basic", file: "Desk.tsx", code: SNIPPETS.basic },
  { id: "taskbar", file: "Taskbar.tsx", code: SNIPPETS.taskbar },
  { id: "persist", file: "persist.tsx", code: SNIPPETS.persist },
  { id: "core", file: "core.ts", code: SNIPPETS.core },
] as const;

/** A window styled as an editor, with tabs (a proper tablist, arrow keys move between tabs). */
export function CodeWin() {
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("basic");
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = TABS.find((tab) => tab.id === active) ?? TABS[0];

  const onKeyDown = (event: KeyboardEvent) => {
    const index = TABS.findIndex((tab) => tab.id === active);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else return;
    event.preventDefault();
    const target = TABS[next];
    if (!target) return;
    setActive(target.id);
    refs.current[target.id]?.focus();
  };

  return (
    <div className="editor">
      <h2 className="sr-only">Code</h2>
      <div className="editor-tabs" role="tablist" aria-label="Examples" onKeyDown={onKeyDown}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls="editor-panel"
            tabIndex={active === tab.id ? 0 : -1}
            className="editor-tab"
            onClick={() => setActive(tab.id)}
          >
            {tab.id}
          </button>
        ))}
        <span className="editor-file">{current.file}</span>
      </div>
      <div id="editor-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="editor-panel">
        <CodeBlock code={current.code} label={`${current.id} example`} />
      </div>
    </div>
  );
}

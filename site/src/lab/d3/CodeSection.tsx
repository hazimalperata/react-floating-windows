import { useState } from "react";
import { SNIPPETS } from "../facts";
import { CodeBlock } from "./CodeBlock";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";


const TABS = [
  { id: "basic", label: "Desk", file: "desk.tsx" },
  { id: "taskbar", label: "Taskbar", file: "taskbar.tsx" },
  { id: "persist", label: "Persist", file: "persist.tsx" },
  { id: "core", label: "Core", file: "core.ts" },
] as const;

export function CodeSection() {
  const phone = usePhone();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("basic");
  const current = TABS.find((entry) => entry.id === tab) ?? TABS[0];
  return (
    <Desk
      id="code"
      field="acid"
      index={6}
      ariaLabelledBy="code-title"
      snap={{ edges: true, windows: true }}
      windows={
        <PosterWindow
          id="code"
          title={current.file}
          x={phone ? "4%" : "32%"}
          y={phone ? 56 : 150}
          w={phone ? "92%" : 700}
          h={phone ? 400 : 540}
          minW={260}
          minH={200}
          fill
          className="pw--code"
        >
          <div className="codetabs" role="group" aria-label="Snippet">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={tab === entry.id}
                onClick={() => setTab(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <CodeBlock code={SNIPPETS[tab]} label={`${current.file}, code`} />
        </PosterWindow>
      }
    >
      <Giant word="Code" />
      <div className="code__grid">
        <div className="col">
          <h2 id="code-title">Code</h2>
          <p>
            This panel is a window too. Move it off the headline. The parts are plain components:
            you write the elements around them.
          </p>
          <p>The taskbar uses useWindows. The core runs without React.</p>
        </div>
      </div>
    </Desk>
  );
}

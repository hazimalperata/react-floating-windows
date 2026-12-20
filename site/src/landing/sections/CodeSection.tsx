import { useRef, useState, type KeyboardEvent } from "react";
import { SNIPPETS } from "../facts";
import { Code } from "../ui/Code";

const TABS = [
  {
    id: "basic",
    name: "Basic",
    color: "red",
    code: SNIPPETS.basic,
    note: "One manager, one boundary, one window.",
  },
  {
    id: "taskbar",
    name: "Taskbar",
    color: "blue",
    code: SNIPPETS.taskbar,
    note: "useWindows() lists them, the manager tiles and cascades them.",
  },
  {
    id: "core",
    name: "Core",
    color: "yellow",
    code: SNIPPETS.core,
    note: "The same manager without React, from react-floating-windows/core.",
  },
] as const;

export function CodeSection() {
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = TABS[active]!;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (active + step + TABS.length) % TABS.length;
    setActive(next);
    buttons.current[next]?.focus();
  };

  return (
    <section className="section" id="code" aria-labelledby="code-title">
      <div className="section__head">
        <p className="kicker kicker--blue">Code</p>
        <h2 id="code-title" className="section__title">
          This is all of it.
        </h2>
        <p className="section__lede">
          Compound parts, so you can render each one as your own element.
        </p>
      </div>
      <div className="codebox">
        <div
          className="codebox__tabs"
          role="tablist"
          aria-label="Code examples"
          onKeyDown={onKeyDown}
        >
          {TABS.map((item, index) => (
            <button
              key={item.id}
              ref={(node) => {
                buttons.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={active === index}
              aria-controls="code-panel"
              tabIndex={active === index ? 0 : -1}
              className={`codebox__tab codebox__tab--${item.color}`}
              onClick={() => setActive(index)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div
          className={`codebox__panel codebox__panel--${tab.color}`}
          role="tabpanel"
          id="code-panel"
          aria-labelledby={`tab-${tab.id}`}
        >
          <p className="codebox__note">{tab.note}</p>
          <Code code={tab.code} label={`${tab.name} example`} className="code--big" />
        </div>
      </div>
    </section>
  );
}

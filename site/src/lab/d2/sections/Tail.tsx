import { HONEST, LICENSE, LINKS, NAME, NUMBERS, SNIPPETS } from "../../facts";
import { Code } from "../Code";
import { Install } from "../Install";
import { Sec } from "../Sec";

export function CodeSection() {
  return (
    <Sec
      n={6}
      title="Code"
      lede="The same window as a printed figure. Real text: select it, copy it."
    >
      <div className="figs">
        <Code fig="FIG. 3" caption="Basic usage" code={SNIPPETS.basic} label="Basic usage" />
        <div className="figs__col">
          <Code fig="FIG. 4" caption="A taskbar from useWindows()" code={SNIPPETS.taskbar} label="Taskbar" />
          <Code fig="FIG. 5" caption="Saving the layout" code={SNIPPETS.persist} label="Persistence" />
          <Code fig="FIG. 6" caption="The core, without React" code={SNIPPETS.core} label="Core without React" />
        </div>
      </div>
    </Sec>
  );
}

function DimBar({ name, kb, max }: { name: string; kb: number; max: number }) {
  return (
    <div className="dimbar">
      <p className="dimbar__name mono">
        <span>{name}</span>
      </p>
      <div className="dimbar__ext" aria-hidden="true" style={{ width: `${(kb / max) * 100}%` }} />
      <div className="dimbar__line bar-draw" aria-hidden="true" style={{ width: `${(kb / max) * 100}%` }} />
      <p className="dimbar__val">
        {kb.toFixed(2)}
        <small>kB</small>
      </p>
    </div>
  );
}

export function Stack() {
  return (
    <Sec
      n={7}
      title="Fits your stack"
      lede="What it runs on, and what it weighs."
    >
      <div className="spec">
        <table className="spec__table">
          <caption className="sr">Specification</caption>
          <tbody>
            <tr>
              <th scope="row">React</th>
              <td>{NUMBERS.reactVersions}</td>
            </tr>
            <tr>
              <th scope="row">Server Components</th>
              <td>Parts can be written directly in a Next.js Server Component</td>
            </tr>
            <tr>
              <th scope="row">Without React</th>
              <td>A framework-free core you can use on its own</td>
            </tr>
            <tr>
              <th scope="row">Runtime dependencies</th>
              <td>{NUMBERS.runtimeDependencies}</td>
            </tr>
            <tr>
              <th scope="row">Tested in</th>
              <td>{NUMBERS.engines}</td>
            </tr>
            <tr>
              <th scope="row">Parts and hooks</th>
              <td>
                {NUMBERS.parts} parts, {NUMBERS.hooks} hooks, {NUMBERS.resizeHandles} resize handles per window
              </td>
            </tr>
          </tbody>
        </table>

        <div>
          <DimBar name="React entry" kb={NUMBERS.reactEntryKb} max={NUMBERS.reactEntryKb} />
          <DimBar name="Core entry, without React" kb={NUMBERS.coreEntryKb} max={NUMBERS.reactEntryKb} />
          <p className="dimnote mono">Measured: min + gzip, React and React DOM excluded.</p>
        </div>
      </div>
    </Sec>
  );
}

export function Close() {
  return (
    <Sec n={8} title="Close" lede="One command, then a window.">
      <div className="close">
        <div className="final">
          <div className="final__row">
            <span className="mono">Install</span>
            <Install />
          </div>
          <div className="final__row">
            <span className="mono">Links</span>
            <div className="final__links">
              <a href={LINKS.github} target="_blank" rel="noreferrer">
                GitHub<span className="sr"> (opens in a new tab)</span>
              </a>
              <a href={LINKS.npm} target="_blank" rel="noreferrer">
                npm<span className="sr"> (opens in a new tab)</span>
              </a>
            </div>
          </div>
          <div className="final__row">
            <span className="mono">Package</span>
            <span className="mono">{NAME}</span>
          </div>
          <div className="final__row">
            <span className="mono">License</span>
            <span className="mono">{LICENSE}</span>
          </div>
        </div>

        <div>
          <h3 className="mono" style={{ margin: "0 0 14px", color: "var(--blue)" }}>
            General notes
          </h3>
          <ol className="notes">
            {HONEST.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ol>
        </div>
      </div>
    </Sec>
  );
}

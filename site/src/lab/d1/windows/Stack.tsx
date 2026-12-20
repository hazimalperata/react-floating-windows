import { NUMBERS } from "../../facts";

const ROWS: readonly (readonly [string, string])[] = [
  ["React", NUMBERS.reactVersions],
  ["Server Components", "Parts can be written directly in a Next.js Server Component"],
  ["Without React", "A framework-free core, imported from react-floating-windows/core"],
  ["Runtime dependencies", String(NUMBERS.runtimeDependencies)],
  ["Tested in", NUMBERS.engines],
  ["API", `${NUMBERS.parts} parts and ${NUMBERS.hooks} hooks`],
  ["Resize handles", `${NUMBERS.resizeHandles}: four edges and four corners`],
];

/** The facts as a specification sheet. */
export function Stack() {
  return (
    <div className="stack">
      <h2 className="sec-h">Fits your stack</h2>
      <dl className="spec">
        {ROWS.map(([term, value]) => (
          <div key={term} className="spec-row">
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="sub-h">Measured size, min + gzip</h3>
      <div className="sizes">
        <div className="size">
          <span className="size-num">{NUMBERS.coreEntryKb}</span>
          <span className="size-unit">kB</span>
          <span className="size-what">the framework-free core</span>
        </div>
        <div className="size">
          <span className="size-num">{NUMBERS.reactEntryKb}</span>
          <span className="size-unit">kB</span>
          <span className="size-what">the React entry, React and React DOM excluded</span>
        </div>
      </div>
    </div>
  );
}

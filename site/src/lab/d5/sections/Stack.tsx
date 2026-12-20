import { NUMBERS } from "../../facts";

/** Facts as chunky badges of different shapes, not a row of equal cards. */
export function Stack() {
  return (
    <section className="section" id="stack" aria-labelledby="stack-title">
      <div className="section__head">
        <p className="kicker kicker--red">Fits your stack</p>
        <h2 id="stack-title" className="section__title">
          Drops into what you have.
        </h2>
      </div>
      <ul className="badges">
        <li className="badge badge--pill badge--blue">
          <strong>{NUMBERS.reactVersions.replace(" and ", " + ")}</strong>
          <span>Works with both</span>
        </li>
        <li className="badge badge--circle badge--yellow">
          <strong>{NUMBERS.runtimeDependencies}</strong>
          <span>runtime dependencies</span>
        </li>
        <li className="badge badge--tab badge--red">
          <strong>{NUMBERS.reactEntryKb.toFixed(2)} kB</strong>
          <span>React entry</span>
        </li>
        <li className="badge badge--blob badge--paper">
          <strong>{NUMBERS.coreEntryKb.toFixed(2)} kB</strong>
          <span>framework-free core</span>
        </li>
        <li className="badge badge--pill badge--ink">
          <strong>Chromium · Firefox · WebKit</strong>
          <span>The three engines it is tested in</span>
        </li>
        <li className="badge badge--tag badge--blue">
          <strong>Server Components</strong>
          <span>Write the parts directly in a Next.js Server Component</span>
        </li>
        <li className="badge badge--square badge--paper">
          <strong>Core without React</strong>
          <span>Use the core on its own</span>
        </li>
      </ul>
      <p className="badges__note">Both sizes are min + gzip, React and React DOM excluded.</p>
    </section>
  );
}

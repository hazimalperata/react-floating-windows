import { HONEST, LICENSE, LINKS, NAME } from "../../facts";
import { CopyInstall } from "../CopyInstall";

function External({ href, children }: { href: string; children: string }) {
  return (
    <a className="ext" href={href} target="_blank" rel="noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** The close: install again, the two links, the licence and the honest notes. */
export function About() {
  return (
    <div className="about">
      <h2 className="sec-h">Install {NAME}</h2>
      <CopyInstall variant="block" />
      <p className="links">
        <External href={LINKS.github}>GitHub</External>
        <External href={LINKS.npm}>npm</External>
        <span className="licence">{LICENSE} licence</span>
      </p>
      <h3 className="sub-h">Good to know</h3>
      <ul className="plain notes">
        {HONEST.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}

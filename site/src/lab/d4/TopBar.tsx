import { INSTALL, LINKS, NAME } from "../facts";
import { CopyButton } from "./Copy";

export function TopBar() {
  return (
    <header className="topbar">
      <span className="brand">
        <span className="brand-mark" aria-hidden="true" />
        {NAME}
      </span>
      <div className="topbar-install">
        <span className="prompt" aria-hidden="true">
          $
        </span>
        <code>{INSTALL}</code>
        <CopyButton text={() => INSTALL} label="Copy install command" shortLabel="Copy install" />
      </div>
      <nav className="topbar-links" aria-label="Project links">
        <a href={LINKS.github} target="_blank" rel="noreferrer">
          GitHub<span className="sr-only"> (opens in a new tab)</span>
        </a>
        <a href={LINKS.npm} target="_blank" rel="noreferrer">
          npm<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </nav>
    </header>
  );
}

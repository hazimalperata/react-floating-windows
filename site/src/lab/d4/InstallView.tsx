import { HONEST, INSTALL, LICENSE, LINKS } from "../facts";
import { CopyButton } from "./Copy";

function External({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** The close, written as a shell file: the command, the links, the licence and the honest notes as comments. */
export function InstallView({ fixed }: { fixed: boolean }) {
  return (
    <div className="editor" data-fixed={fixed && false ? "" : undefined}>
      <div className="editor-scroll install-view" role="group" aria-label="install.sh">
        <pre className="code" data-lang="sh">
          <code>
            <span className="line" data-key="install">
              <span className="code-text">
                <span className="t-sign">$ </span>
                <span className="t-identifier">{INSTALL}</span>
              </span>
              <span className="cursor" aria-hidden="true" />
            </span>
            <span className="line">
              <CopyButton text={() => INSTALL} label="Copy install command" />
            </span>
            <span className="line">
              <span className="code-text">
                <span className="t-comment"># links</span>
              </span>
            </span>
            <span className="line">
              <span className="code-text">
                <span className="t-property">github </span>
                <External href={LINKS.github}>GitHub</External>
              </span>
            </span>
            <span className="line">
              <span className="code-text">
                <span className="t-property">npm    </span>
                <External href={LINKS.npm}>npm</External>
              </span>
            </span>
            <span className="line">
              <span className="code-text" />
            </span>
            <span className="line">
              <span className="code-text">
                <span className="t-comment"># licence: {LICENSE}</span>
              </span>
            </span>
            {HONEST.map((note) => (
              <span className="line" key={note}>
                <span className="code-text">
                  <span className="t-comment"># {note}</span>
                </span>
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

import { HONEST, INSTALL, LICENSE, LINKS, NAME } from "../facts";
import { CopyButton } from "./CopyButton";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";


function External({ href, children }: { href: string; children: string }) {
  return (
    <a className="chip chip--link" href={href} target="_blank" rel="noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function Close() {
  const phone = usePhone();
  return (
    <Desk
      id="close"
      field="ink"
      index={8}
      className="close"
      ariaLabelledBy="close-title"
      snap={{ edges: true, windows: true }}
      windows={
        <PosterWindow
          id="notes"
          title="Good to know"
          x={phone ? "6%" : "62%"}
          y={phone ? 56 : 70}
          w={phone ? "88%" : 380}
          h={phone ? 270 : 280}
          plate={<Giant word="Install" copy />}
          minH={160}
        >
          <div className="pw__sticker">
            <ul>
              {HONEST.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </PosterWindow>
      }
    >
      <Giant word="Install" />
      <div className="close__grid">
        <div className="col">
          <h2 id="close-title">Install it</h2>
          <p>
            {NAME} is open source under the {LICENSE} licence.
          </p>
        </div>
        <div className="close__install">
          <code>
            npm install
            <br />
            react-floating-windows
          </code>
          <CopyButton text={INSTALL} />
        </div>
        <div className="close__links">
          <External href={LINKS.github}>GitHub</External>
          <External href={LINKS.npm}>npm</External>
        </div>
      </div>
    </Desk>
  );
}

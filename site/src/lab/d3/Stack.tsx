import { CAPABILITIES, NUMBERS } from "../facts";
import { Desk } from "./Desk";
import { Giant } from "./Giant";
import { PosterWindow } from "./PosterWindow";
import { usePhone } from "./useMedia";

const STACK = CAPABILITIES[6].items;

export function Stack() {
  const phone = usePhone();
  return (
    <Desk
      id="stack"
      field="cobalt"
      index={7}
      ariaLabelledBy="stack-title"
      snap={{ edges: true, windows: true }}
      windows={
        <PosterWindow
          id="stack"
          title="Works with"
          x={phone ? "6%" : "58%"}
          y={phone ? 56 : 150}
          w={phone ? "88%" : 330}
          h={phone ? 250 : 250}
          plate={<Giant word="Fits" copy />}
        >
          <div className="pw__sticker">
            <ul>
              <li>{NUMBERS.reactVersions}</li>
              <li>Next.js Server Components</li>
              <li>{NUMBERS.engines}</li>
              <li>A core without React</li>
            </ul>
          </div>
        </PosterWindow>
      }
    >
      <Giant word="Fits" />
      <div className="stack__grid">
        <div className="col">
          <h2 id="stack-title">Fits your stack</h2>
          <ul>
            {STACK.map((item) => (
              <li key={item}>{item}</li>
            ))}
            <li>Tested in {NUMBERS.engines}</li>
          </ul>
        </div>
        <dl className="numerals">
          <div>
            <dt>runtime dependencies</dt>
            <dd>{NUMBERS.runtimeDependencies}</dd>
          </div>
          <div>
            <dt>kB min + gzip, the React entry</dt>
            <dd>{NUMBERS.reactEntryKb.toFixed(2)}</dd>
          </div>
          <div>
            <dt>kB min + gzip, the core on its own</dt>
            <dd>{NUMBERS.coreEntryKb.toFixed(2)}</dd>
          </div>
        </dl>
      </div>
    </Desk>
  );
}

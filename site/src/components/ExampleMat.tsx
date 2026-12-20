import { useEffect, useRef, useState } from "react";
import { examples } from "../examples/registry";

type Props = {
  file: string;
  tone: "yellow" | "blue" | "red";
  note?: string;
};

/**
 * A live example on a play mat. The example is the file as written: nothing here reaches into it,
 * the mat only draws a box and a floor around it and can mount it again.
 */
export function ExampleMat({ file, tone, note }: Props) {
  const Example = examples[file];
  const [run, setRun] = useState(0);
  const mat = useRef<HTMLDivElement>(null);

  // The decorations are drawn from the start. Once the mat hydrates, which is when it scrolls
  // into view, they settle with a short slide; a page without script just shows them.
  useEffect(() => {
    mat.current?.setAttribute("data-settle", "");
  }, []);

  if (!Example) throw new Error(`No example is registered for ${file}`);
  // Reset mounts the example again; it does not clear what an example saved for itself.
  const text =
    note ??
    (file === "styled.tsx"
      ? undefined
      : file === "persist.tsx"
        ? "Unstyled on purpose. Saved in this browser: Reset keeps it"
        : "Unstyled on purpose");

  return (
    <div className="example-mat" data-tone={tone} ref={mat}>
      <div className="example-mat__bar" data-pagefind-ignore>
        <span className="example-mat__file">{file}</span>
        {text ? <span className="example-mat__note">{text}</span> : null}
        <button type="button" className="press press--small" onClick={() => setRun(run + 1)}>
          Reset
        </button>
      </div>
      <div className="example-mat__floor">
        <span className="example-mat__dots" aria-hidden="true" />
        <span className="example-mat__quarter" aria-hidden="true" />
        <Example key={run} />
      </div>
    </div>
  );
}

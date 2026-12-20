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

  // The decorations settle once, when the mat is first on screen. It hydrates when it scrolls
  // into view, so a frame after mounting is the first moment it can be seen.
  useEffect(() => {
    const frame = requestAnimationFrame(() => mat.current?.setAttribute("data-seen", ""));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!Example) throw new Error(`No example is registered for ${file}`);
  const text = note ?? (file === "styled.tsx" ? undefined : "Unstyled on purpose");

  return (
    <div className="example-mat" data-tone={tone} ref={mat}>
      <div className="example-mat__bar">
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

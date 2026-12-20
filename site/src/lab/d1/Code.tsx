import { useMemo } from "react";
import { highlight } from "sugar-high";

/** Real, selectable text, coloured by sugar-high. Focusable so that the keyboard can scroll it. */
export function CodeBlock({ code, label }: { code: string; label: string }) {
  const html = useMemo(() => highlight(code), [code]);
  return (
    <pre className="code" tabIndex={0} aria-label={label}>
      <code dangerouslySetInnerHTML={{ __html: html }} />
    </pre>
  );
}

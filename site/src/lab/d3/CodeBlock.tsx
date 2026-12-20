import { highlight } from "sugar-high";

/** Real, selectable text, coloured by sugar-high through CSS variables (see code.css). */
export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <pre className="code" tabIndex={0} aria-label={label}>
      <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
    </pre>
  );
}

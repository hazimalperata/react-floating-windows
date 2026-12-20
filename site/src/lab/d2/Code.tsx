import { useMemo, useRef, useState } from "react";
import { highlight } from "sugar-high";

type Props = {
  code: string;
  /** "FIG. 3" */
  fig?: string;
  caption?: string;
  /** Print line numbers and a copy button. */
  numbered?: boolean;
  label: string;
};

/** Code as real, selectable text, highlighted with sugar-high, printed as a figure. */
export function Code({ code, fig, caption, numbered = true, label }: Props) {
  const html = useMemo(() => highlight(code), [code]);
  const pre = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const range = document.createRange();
      if (pre.current) range.selectNodeContents(pre.current);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <figure className="fig">
      <div className={fig ? "fig__bar mono" : "fig__bar fig__bar--bare mono"}>
        <span>{fig ?? ""}</span>
        <button type="button" className="fig__copy mono" onClick={onCopy}>
          {copied ? "Copied" : "Copy"}
        </button>
        <span className="sr" role="status" aria-live="polite">
          {copied ? `${label} copied` : ""}
        </span>
      </div>
      <pre className={numbered ? "fig__pre fig__pre--n" : "fig__pre"} ref={pre} tabIndex={0} aria-label={label}>
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
      {caption ? <figcaption className="fig__cap mono">{`${fig ?? ""} ${caption}`.trim()}</figcaption> : null}
    </figure>
  );
}

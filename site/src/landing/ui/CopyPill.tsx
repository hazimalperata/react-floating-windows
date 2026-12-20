import { useEffect, useRef, useState } from "react";
import { CopyIcon } from "./icons";

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fall through to the selection based copy.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

type Props = {
  text: string;
  /** "pill" is the hero form; "inline" sits inside a window. */
  variant?: "pill" | "inline" | "solo";
  label?: string;
};

/** The install command with a round copy button, a visible "Copied" state and a live announcement. */
export function CopyPill({ text, variant = "pill", label = "Copy install command" }: Props) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    const ok = await writeClipboard(text);
    if (!ok) return;
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className={`copy-pill copy-pill--${variant}`} data-copied={copied ? "" : undefined}>
      <code className="copy-pill__text" hidden={variant === "solo"}>
        <span aria-hidden="true" className="copy-pill__prompt">
          $
        </span>
        {text}
      </code>
      <button
        type="button"
        className="copy-pill__button"
        onClick={copy}
        aria-label={label}
        data-no-drag
      >
        <CopyIcon done={copied} />
        <span className="copy-pill__state" aria-hidden="true">
          {copied ? "Copied" : "Copy"}
        </span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </div>
  );
}

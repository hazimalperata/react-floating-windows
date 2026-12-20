import { useRef, useState } from "react";
import { INSTALL } from "../facts";

async function copy(text: string, fallback: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!fallback) return false;
    const range = document.createRange();
    range.selectNodeContents(fallback);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

/** The install command with a copy button, a visible Copied state and a polite announcement. */
export function Install({ className = "" }: { className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const code = useRef<HTMLElement>(null);
  const timer = useRef<number>(0);

  const onCopy = async () => {
    const ok = await copy(INSTALL, code.current);
    setState(ok ? "copied" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2200);
  };

  return (
    <div className={`install ${className}`} data-state={state}>
      <span className="install__label mono" aria-hidden="true">
        Install
      </span>
      <code className="install__cmd" ref={code}>
        <span aria-hidden="true" className="install__prompt">
          $
        </span>{" "}
        {INSTALL}
      </code>
      <button type="button" className="install__copy cmd" onClick={onCopy}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
          {state === "copied" ? (
            <path d="M1.5 6.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.5" />
          ) : (
            <path
              d="M4 1.5h6.5V8M1.5 4H8v6.5H1.5z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          )}
        </svg>
        {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : "Copy"}
      </button>
      <span className="sr" role="status" aria-live="polite">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Copy failed" : ""}
      </span>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { INSTALL } from "../facts";

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fall through to the selection route (insecure origins, denied permission).
  }
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(field);
    field.select();
    const done = document.execCommand("copy");
    field.remove();
    return done;
  } catch {
    return false;
  }
}

/** The install command with a copy button, an on-screen "Copied" state and a polite announcement. */
export function CopyInstall({ variant }: { variant: "bar" | "block" }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    if (!(await writeClipboard(INSTALL))) return;
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`copy copy-${variant}`}>
      <code className="copy-code">
        <span className="copy-prompt" aria-hidden="true">
          $
        </span>
        {INSTALL}
      </code>
      <button type="button" className="copy-btn" data-no-drag="" data-copied={copied ? "" : undefined} onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? "Install command copied to the clipboard" : ""}
      </span>
    </div>
  );
}

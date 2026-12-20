import { useCallback, useEffect, useRef, useState } from "react";

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API refused (insecure origin, permissions): fall back to a selection.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** A copy action with a visible and announced "Copied" state. */
export function useCopy(text: () => string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(async () => {
    if (await writeClipboard(text())) {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    }
  }, [text]);
  return { copied, copy };
}

export function CopyButton({
  text,
  label,
  shortLabel,
  className = "copy",
}: {
  text: () => string;
  label: string;
  /** Shown instead of the label on narrow screens. */
  shortLabel?: string;
  className?: string;
}) {
  const { copied, copy } = useCopy(text);
  return (
    <>
      <button type="button" className={className} data-copied={copied ? "" : undefined} onClick={copy}>
        <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true" focusable="false">
          {copied ? (
            <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          ) : (
            <path
              d="M4.5 4.5h7v7h-7zM2.5 9.5v-7h7"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          )}
        </svg>
        {copied ? (
          <span>Copied</span>
        ) : shortLabel ? (
          <>
            <span className="lbl-long">{label}</span>
            <span className="lbl-short">{shortLabel}</span>
          </>
        ) : (
          <span>{label}</span>
        )}
      </button>
      <span className="sr-only" role="status" aria-live="polite" data-site>
        {copied ? "Copied to the clipboard" : ""}
      </span>
    </>
  );
}

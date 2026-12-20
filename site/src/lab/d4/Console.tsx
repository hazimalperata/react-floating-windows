import { useEffect } from "react";
import { log, useLog } from "./bus";

/**
 * The announcements a screen reader hears. The library writes them into a polite live region
 * that is visually hidden; this watches those regions and prints the text as it arrives.
 */
function useAnnouncements() {
  useEffect(() => {
    const last = new WeakMap<Element, string>();
    const read = (node: Element) => {
      const text = (node.textContent ?? "").trim();
      const before = last.get(node) ?? "";
      last.set(node, text);
      if (text && text !== before) log("announce", "live region", `"${text}"`);
    };
    const observer = new MutationObserver((records) => {
      const seen = new Set<Element>();
      for (const record of records) {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        const region = target?.closest('[role="status"][aria-live="polite"]');
        if (region && !region.hasAttribute("data-site") && !seen.has(region)) {
          seen.add(region);
          read(region);
        }
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, []);
}

export function Console({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const entries = useLog();
  useAnnouncements();
  return (
    <section className="console" data-open={open ? "" : undefined} aria-label="Event console">
      <button type="button" className="console-head" aria-expanded={open} onClick={onToggle}>
        <span className="console-caret" aria-hidden="true" />
        <span>console</span>
        <span className="console-hint">events and announcements, newest first</span>
      </button>
      {open ? (
        <ol className="console-body" role="log" aria-live="off" aria-label="Events from the windows">
          {entries.length === 0 ? <li className="console-empty">Move a window to see its events here.</li> : null}
          {entries.map((entry) => (
            <li key={entry.id} className={`entry entry-${entry.kind}`}>
              <span className="entry-name">{entry.name}</span>
              <span className="entry-detail">{entry.detail}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

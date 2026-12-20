import { useCallback, useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";

/** Present to assistive technology, invisible and out of the layout. */
const VISUALLY_HIDDEN: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
};

/** A burst of key presses is one announcement: the last message wins. */
const DEBOUNCE_MS = 400;
/** Long enough for a screen reader to see the region empty, so a repeated text is read again. */
const REFILL_MS = 50;
/** A user who browses later must not read a message about something long past. */
const CLEAR_MS = 5000;

type Timer = ReturnType<typeof setTimeout>;

/**
 * The announcement queue of one manager. The text is written straight to the element, not
 * through state, so an announcement re-renders nothing.
 */
export function useAnnouncer() {
  const region = useRef<HTMLElement | null>(null);
  const timers = useRef<{ wait?: Timer; refill?: Timer; clear?: Timer }>({});

  const announce = useCallback((message: string) => {
    const pending = timers.current;
    clearTimeout(pending.wait);
    clearTimeout(pending.refill);
    clearTimeout(pending.clear);
    pending.wait = setTimeout(() => {
      const node = region.current;
      if (node === null) return;
      node.textContent = "";
      pending.refill = setTimeout(() => {
        node.textContent = message;
        pending.clear = setTimeout(() => {
          node.textContent = "";
        }, CLEAR_MS);
      }, REFILL_MS);
    }, DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      clearTimeout(pending.wait);
      clearTimeout(pending.refill);
      clearTimeout(pending.clear);
    };
  }, []);

  const regionRef = useCallback((node: HTMLElement | null) => {
    region.current = node;
  }, []);

  return { announce, regionRef };
}

const subscribeNothing = () => () => undefined;
const onClient = () => true;
const onServer = () => false;

type AnnouncerProps = {
  regionRef: (node: HTMLElement | null) => void;
  helpId: string;
  help: string;
};

/**
 * The live region and the title bar's help text. Rendered after mount only: the server output
 * has neither, and the first client render matches it, so hydration has nothing to correct.
 */
export function Announcer({ regionRef, helpId, help }: AnnouncerProps) {
  const mounted = useSyncExternalStore(subscribeNothing, onClient, onServer);
  if (!mounted) return null;
  return (
    <>
      <div
        ref={regionRef}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={VISUALLY_HIDDEN}
      />
      <div id={helpId} style={VISUALLY_HIDDEN}>
        {help}
      </div>
    </>
  );
}

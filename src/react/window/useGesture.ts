import {
  useEffect,
  useRef,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { getWindow, type Point, type ResizeDirection } from "../../core";
import { useManagerContext, useWindowContext, type ManagerContextValue } from "../context";

type Store = ManagerContextValue["store"];
// Inferred rather than named: the handle's type is renamed in the core.
type Handle = NonNullable<ReturnType<Store["beginGesture"]>>;
/** `quiet`: the handle is unmounting, so focus is not moved. */
type End = (how: "commit" | "cancel", quiet?: boolean) => void;

export type GestureOptions = {
  kind: "move" | { resize: ResizeDirection };
  enabled: boolean;
  /** Client pixels the pointer must travel before the gesture starts. 0 starts on press. */
  threshold: number;
  /** A press on a control inside the handle belongs to the control, not to a drag. */
  ignoreInteractive: boolean;
};

/** Native controls, a label (a press on it works its control), and elements with a control role. */
const INTERACTIVE = [
  "button",
  "a[href]",
  "input",
  "select",
  "textarea",
  "summary",
  "label",
  '[contenteditable]:not([contenteditable="false"])',
  ...[
    "button",
    "checkbox",
    "switch",
    "slider",
    "tab",
    "menuitem",
    "option",
    "radio",
    "combobox",
    "textbox",
    "link",
  ].map((role) => `[role="${role}"]`),
  "[data-no-drag]",
].join(", ");

/**
 * Whether an event on `target` belongs to a control inside `handle` (a button, a field, a
 * `data-no-drag` element) rather than to the handle itself. Shared by the press that starts a
 * drag, the browser's own drag start and the double click that toggles maximize, so all three
 * leave the same things alone. Only elements inside the handle count: a handle that itself has
 * a control role (a title bar rendered as `role="tab"`, say) still drags.
 */
export function isOnControl(handle: HTMLElement, target: EventTarget | null): boolean {
  // `closest` is checked instead of `instanceof Element`: a target in an iframe or popup
  // document is an element of another realm.
  const node = target as Partial<Element> | null;
  if (node === null || typeof node.closest !== "function") return false;
  const control = node.closest(INTERACTIVE);
  if (control === null || control === handle) return false;
  // A target outside the handle's own DOM reached it through a React portal; any control
  // on its way up is then the portal content's own.
  return handle.contains(control) || !handle.contains(target as Node);
}

/** The inline values the document element had, so that ending a gesture puts exactly those back. */
function lockSelection(root: HTMLElement): () => void {
  const properties = ["user-select", "-webkit-user-select"];
  const saved = properties.map((name) => ({
    name,
    value: root.style.getPropertyValue(name),
    priority: root.style.getPropertyPriority(name),
  }));
  for (const name of properties) root.style.setProperty(name, "none");
  return () => {
    for (const { name, value, priority } of saved) {
      if (value === "") root.style.removeProperty(name);
      else root.style.setProperty(name, value, priority);
    }
  };
}

/**
 * Pointer handling for a part that drags or resizes its window. The store does the geometry;
 * this turns pointer events into points in the surface's own coordinates, once per frame.
 * Everything a session attaches to the document is removed by one `end`, which also runs when
 * the part unmounts.
 */
export function useGesture({ kind, enabled, threshold, ignoreInteractive }: GestureOptions) {
  const { store, surface } = useManagerContext("A window handle");
  const { id, focusAfterGesture } = useWindowContext("A window handle");
  const active = useRef<End | null>(null);
  /** When a gesture of this handle last ended, so a double click after a drag can be told. */
  const endedAt = useRef<number | null>(null);

  useEffect(
    () => () => {
      active.current?.("cancel", true);
    },
    [],
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || event.button !== 0 || !event.isPrimary) return;
    const win = getWindow(store.getSnapshot(), id);
    if (win === undefined || !win.open || win.stage === "minimized") return;
    if (surface === null) return;
    const element = event.currentTarget;
    if (ignoreInteractive && isOnControl(element, event.target)) return;
    // A session whose end event never arrived (a missed release) must not lock the handle: a
    // new press lands where the pointer is now, so the old drag ends where it stopped.
    active.current?.("commit");
    const doc = element.ownerDocument;
    const defaultView = doc.defaultView;
    if (defaultView === null) return;
    // Declared after the check so the hoisted handlers below see it as non-null.
    const view: Window = defaultView;

    // Cached once, since measuring on every move would force a layout per event. So the page or
    // the surface scrolling during a drag is not followed, and `enabled` is read here: turning
    // it off mid-drag lets the running gesture finish.
    const box = surface.getBoundingClientRect();
    const scaleX = surface.offsetWidth === 0 ? 1 : box.width / surface.offsetWidth;
    const scaleY = surface.offsetHeight === 0 ? 1 : box.height / surface.offsetHeight;
    const { clientLeft, clientTop, scrollLeft, scrollTop } = surface;
    const toSurface = (clientX: number, clientY: number): Point => ({
      x: (clientX - box.left) / scaleX - clientLeft + scrollLeft,
      y: (clientY - box.top) / scaleY - clientTop + scrollTop,
    });

    const pointerId = event.pointerId;
    const downX = event.clientX;
    const downY = event.clientY;
    const downPoint = toSurface(downX, downY);

    let gesture: Handle | null = null;
    let pending: Point | null = null;
    let frame: number | null = null;
    let unlock: (() => void) | null = null;
    let unsubscribe: (() => void) | null = null;
    let ended = false;

    const cancelFrame = () => {
      if (frame !== null) view.cancelAnimationFrame(frame);
      frame = null;
    };
    const flush = () => {
      cancelFrame();
      const point = pending;
      pending = null;
      if (point !== null) gesture?.update(point);
    };

    const end: End = (how, quiet = false) => {
      if (ended) return;
      ended = true;
      doc.removeEventListener("pointermove", onMove, true);
      doc.removeEventListener("pointerup", onUp, true);
      doc.removeEventListener("pointercancel", onCancel, true);
      doc.removeEventListener("lostpointercapture", onLost, true);
      doc.removeEventListener("keydown", onKey, true);
      unsubscribe?.();
      if (how === "commit") flush();
      else {
        cancelFrame();
        pending = null;
      }
      // A monotonic clock, the same one `endedWithin` reads: a wall clock that is set back
      // would read as "just ended".
      if (gesture !== null) endedAt.current = performance.now();
      if (how === "commit") gesture?.commit();
      else gesture?.cancel();
      unlock?.();
      try {
        if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
      } catch {
        // The element may already be detached, or the id may never have been capturable.
      }
      if (active.current === end) active.current = null;
      // A touch press, or a press that a consumer kept from focusing, leaves focus where it
      // was: the window the user just moved is the one the keyboard should be in.
      if (gesture !== null && !quiet) focusAfterGesture();
    };

    /** Returns false when the store refused; the session is then over. */
    const start = (): boolean => {
      gesture = store.beginGesture(id, kind, downPoint);
      if (gesture === null) {
        end("cancel");
        return false;
      }
      // Captured only now, not at the press: a plain click on the handle, or on a child with its
      // own click handler, must not be retargeted to the handle.
      try {
        element.setPointerCapture(pointerId);
      } catch {
        // A synthesized pointer id cannot be captured; the document listeners still work.
      }
      unlock = lockSelection(doc.documentElement);
      // A window that closes, or a gesture the store ends by itself, ends this session too.
      unsubscribe = store.subscribe(() => {
        if (store.getSnapshot().gesture?.id !== id) end("cancel");
      });
      return true;
    };

    function onMove(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      // A mouse that moves with no button down missed its release (outside the window, say).
      if (e.pointerType === "mouse" && e.buttons === 0) {
        end("commit");
        return;
      }
      if (gesture === null) {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) < threshold) return;
        if (!start()) return;
      }
      pending = toSurface(e.clientX, e.clientY);
      frame ??= view.requestAnimationFrame(() => {
        frame = null;
        flush();
      });
    }
    function onUp(e: PointerEvent) {
      if (e.pointerId === pointerId) end("commit");
    }
    function onCancel(e: PointerEvent) {
      if (e.pointerId === pointerId) end("cancel");
    }
    function onLost(e: PointerEvent) {
      // Only a started session holds a capture of its own, and only on its element. Before that,
      // a loss is the previous session's release arriving late (the browser reports it before the
      // next pointer event), or a child giving up an implicit touch capture.
      if (gesture !== null && e.pointerId === pointerId && e.target === element) end("commit");
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Before the threshold nothing is happening yet, so the key is not ours to swallow.
      if (gesture !== null) {
        e.preventDefault();
        e.stopPropagation();
      }
      end("cancel");
    }

    active.current = end;
    doc.addEventListener("pointermove", onMove, true);
    doc.addEventListener("pointerup", onUp, true);
    doc.addEventListener("pointercancel", onCancel, true);
    doc.addEventListener("lostpointercapture", onLost, true);
    doc.addEventListener("keydown", onKey, true);
    if (threshold <= 0) start();
  };

  /** Whether a gesture of this handle ended within the last `ms` milliseconds. */
  const endedWithin = (ms: number) =>
    endedAt.current !== null && performance.now() - endedAt.current < ms;

  // A press on an image or on selected text inside the handle would otherwise start the
  // browser's own drag and data transfer, which cancels the pointer and leaves the window where
  // it was. What the handle does not drag from (the same test as the press) keeps its own native
  // drag: a tab strip reordered by drag and drop, a link, text in a field. A consumer's own
  // `onDragStart` runs first.
  const onDragStart = (event: ReactDragEvent<HTMLElement>) => {
    if (ignoreInteractive && isOnControl(event.currentTarget, event.target)) return;
    event.preventDefault();
  };

  return { onPointerDown, onDragStart, endedWithin };
}

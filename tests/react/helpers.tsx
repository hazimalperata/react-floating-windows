import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, expect, vi, type MockInstance } from "vitest";
import { render } from "vitest-browser-react";
import { createWindowManager, WindowManager } from "../../src";
import type { WindowManagerRootProps } from "../../src/react/manager/WindowManagerRoot";

// Typed loosely: the callbacks exist in React 19 only, and React 18 ignores unknown options.
const silentRootErrors: Record<string, () => undefined> = {
  onCaughtError: () => undefined,
  onUncaughtError: () => undefined,
};

type RenderOptions = {
  /** Default true. Render-count tests turn it off: StrictMode renders twice on purpose. */
  strict?: boolean;
  /** Errors an error boundary catches are logged by React; tests that expect one silence that. */
  expectErrors?: boolean;
};

export function renderApp(
  ui: ReactNode,
  { strict = true, expectErrors = false }: RenderOptions = {},
) {
  return render(ui, {
    wrapper: strict ? StrictMode : undefined,
    createRootOptions: expectErrors ? silentRootErrors : undefined,
  });
}

/**
 * Call once at the top of a test file: every test then fails if `console.error` was called,
 * except when the test calls `allow()` first.
 */
export function failOnConsoleError() {
  let spy: MockInstance<typeof console.error> | undefined;
  let allowed = false;
  beforeEach(() => {
    allowed = false;
    spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    const calls = spy?.mock.calls ?? [];
    spy?.mockRestore();
    if (!allowed) expect(calls, "console.error was called").toEqual([]);
  });
  return {
    allow() {
      allowed = true;
    },
  };
}

type DesktopOptions = RenderOptions & {
  /** Props of the `WindowManager.Root`. Default: a store created here. */
  root?: Omit<WindowManagerRootProps, "children">;
  /** Size of the boundary. Default 800 x 600. */
  size?: { width: number; height: number };
};

/**
 * A manager root with an `800 x 600` boundary, and `children` beside it (a window root may
 * be declared outside the boundary). Returns the store, the boundary element and a
 * `rerender` that keeps the same root and boundary.
 */
export async function renderDesktop(
  children: ReactNode,
  { root, size = { width: 800, height: 600 }, ...options }: DesktopOptions = {},
) {
  const store = root?.manager ?? createWindowManager();
  const tree = (content: ReactNode) => (
    <WindowManager.Root {...root} manager={store}>
      <WindowManager.Boundary data-testid="boundary" style={{ ...size }} />
      {content}
    </WindowManager.Root>
  );
  const screen = await renderApp(tree(children), options);
  return {
    screen,
    store,
    /** The boundary element. */
    boundary: () => screen.getByTestId("boundary").element() as HTMLElement,
    rerender: (next: ReactNode) => screen.rerender(tree(next)),
  };
}

type PointerInit = {
  x: number;
  y: number;
  pointerType?: "mouse" | "touch" | "pen";
  button?: number;
  isPrimary?: boolean;
};

/** Each pointer type has its own id, as a real device does. */
const POINTER_IDS = { mouse: 1, touch: 2, pen: 3 } as const;
/** The `buttons` bit of a `button` value. */
const buttonsOf = (button: number) => (button === 0 ? 1 : button === 2 ? 2 : button === 1 ? 4 : 0);

/**
 * Dispatches real `PointerEvent`s on an element, as a captured pointer would deliver them (all
 * on the element, bubbling to the document). Coordinates are client coordinates, plus the
 * top-left of `origin` when one is given. `buttons` follows the pressed button: it is set on
 * `move` while pressed and 0 after `up`.
 */
export function pointer(element: Element, origin?: Element) {
  let type: "mouse" | "touch" | "pen" = "mouse";
  let primary = true;
  let held = 0;
  let last = { x: 0, y: 0 };
  const offset = () => {
    const box = origin?.getBoundingClientRect();
    return { x: box?.left ?? 0, y: box?.top ?? 0 };
  };
  const fire = (name: string, init: Partial<PointerEventInit>) => {
    const event = new PointerEvent(name, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: POINTER_IDS[type],
      pointerType: type,
      isPrimary: primary,
      clientX: last.x,
      clientY: last.y,
      view: window,
      ...init,
    });
    element.dispatchEvent(event);
    return event;
  };
  return {
    down({ x, y, pointerType = "mouse", button = 0, isPrimary = true }: PointerInit) {
      type = pointerType;
      primary = isPrimary;
      held = buttonsOf(button);
      last = { x: x + offset().x, y: y + offset().y };
      return fire("pointerdown", { button, buttons: held });
    },
    /** `buttons` overrides what is reported, to simulate a release the page never saw. */
    move({ x, y, buttons = held }: { x: number; y: number; buttons?: number }) {
      last = { x: x + offset().x, y: y + offset().y };
      return fire("pointermove", { button: -1, buttons });
    },
    up() {
      held = 0;
      return fire("pointerup", { button: 0, buttons: 0 });
    },
    cancel() {
      held = 0;
      return fire("pointercancel", { button: -1, buttons: 0 });
    },
    /** Dispatched on `target` (default: the element), where the browser fires it. */
    lostCapture(target: Element = element) {
      const event = new PointerEvent("lostpointercapture", {
        bubbles: true,
        composed: true,
        pointerId: POINTER_IDS[type],
        pointerType: type,
        isPrimary: primary,
        view: window,
      });
      target.dispatchEvent(event);
      return event;
    },
  };
}

type Registration = { type: string; listener: unknown; capture: boolean };

/**
 * Records the document listeners a gesture session adds and removes, for the types it uses.
 * `balanced()` fails unless something was added and every addition has its removal.
 */
export function trackDocumentListeners() {
  const types = new Set([
    "pointermove",
    "pointerup",
    "pointercancel",
    "lostpointercapture",
    "keydown",
  ]);
  const added: Registration[] = [];
  const removed: Registration[] = [];
  const capture = (options: unknown) =>
    typeof options === "object" && options !== null
      ? Boolean((options as { capture?: boolean }).capture)
      : Boolean(options);
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  const addSpy = vi
    .spyOn(document, "addEventListener")
    .mockImplementation((type: string, listener: unknown, options?: unknown) => {
      if (types.has(type)) added.push({ type, listener, capture: capture(options) });
      add(type, listener as EventListener, options as AddEventListenerOptions);
    });
  const removeSpy = vi
    .spyOn(document, "removeEventListener")
    .mockImplementation((type: string, listener: unknown, options?: unknown) => {
      if (types.has(type)) removed.push({ type, listener, capture: capture(options) });
      remove(type, listener as EventListener, options as EventListenerOptions);
    });
  return {
    balanced() {
      expect(added.length, "the session added no document listener").toBeGreaterThan(0);
      const left = [...removed];
      const missing = added.filter((entry) => {
        const at = left.findIndex(
          (r) =>
            r.type === entry.type && r.listener === entry.listener && r.capture === entry.capture,
        );
        if (at < 0) return true;
        left.splice(at, 1);
        return false;
      });
      expect(
        missing.map((entry) => entry.type),
        "listeners never removed",
      ).toEqual([]);
    },
    restore() {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    },
  };
}

/** Waits for the next animation frame. A frame requested earlier runs before this one. */
export function flushFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** Catches what a subtree throws while rendering or in its effects. */
export { ErrorCatcher } from "./ErrorCatcher";
export type { ReactNode };

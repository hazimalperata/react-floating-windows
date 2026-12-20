import { forwardRef, isValidElement, type ReactNode, type Ref } from "react";
import type { SnapZone } from "../../core";
import {
  useManagerContext,
  useWindowContext,
  useWindowPartState,
  type WindowPartState,
} from "../context";
import { useRenderElement, type PartProps } from "../render";
import { runAndAnnounce } from "./announceStage";
import { buttonType, containsText, stateAttributes } from "./attributes";

/**
 * The props of `Window.Close`, `Window.Minimize`, `Window.Maximize` and `Window.Snap`. A button
 * whose content has no letter or digit (an icon, or a glyph such as "×") gets its name from
 * `labels`; one with text is named by its text. A letter used as a glyph ("X") counts as text:
 * pass `aria-label` for it.
 */
export type WindowButtonProps = PartProps<WindowPartState, "button">;
export type WindowSnapProps = WindowButtonProps & {
  /** The half or quarter of the surface the button puts the window in. */
  zone: SnapZone;
};

/**
 * Whether the default label applies. It does not when the consumer named the button, or when
 * visible text is there (a default English label over text in another language would be
 * wrong). An icon is not text, and neither is a glyph without a letter or digit ("×", "—"), so
 * those buttons get the label.
 */
function needsLabel(props: WindowButtonProps): boolean {
  if (props["aria-label"] !== undefined || props["aria-labelledby"] !== undefined) return false;
  if (containsText(props.children)) return false;
  return !(
    isValidElement<{ children?: ReactNode }>(props.render) &&
    containsText(props.render.props.children)
  );
}

/**
 * The shared body of the four buttons. `data-no-drag` keeps a title bar from starting a drag
 * when one of them is pressed. The default label is only for buttons that show no content of
 * their own, so it never overrides visible text.
 */
function useWindowButton(
  part: string,
  props: WindowButtonProps,
  ref: Ref<HTMLElement>,
  label: (state: WindowPartState) => string,
  run: (id: string) => void,
) {
  const { id } = useWindowContext(part);
  const state = useWindowPartState(id);
  return useRenderElement("button", { ...props, ref }, state, {
    props: {
      type: buttonType(props.render),
      "aria-label": needsLabel(props) ? label(state) : undefined,
      onClick: () => run(id),
    },
    dataAttributes: { ...stateAttributes(state), "data-no-drag": true },
  });
}

/** Closes the window (asks the parent, for a controlled one). */
export const Close = forwardRef<HTMLElement, WindowButtonProps>(function Close(props, ref) {
  const { labels } = useManagerContext("Window.Close");
  const { requestOpen } = useWindowContext("Window.Close");
  return useWindowButton(
    "Window.Close",
    props,
    ref,
    () => labels.close,
    () => requestOpen(false),
  );
});

/** Minimizes the window, and announces it (`labels.minimized`). */
export const Minimize = forwardRef<HTMLElement, WindowButtonProps>(function Minimize(props, ref) {
  const { labels, store, announce } = useManagerContext("Window.Minimize");
  return useWindowButton(
    "Window.Minimize",
    props,
    ref,
    () => labels.minimize,
    (id) => runAndAnnounce(store, labels, announce, id, "minimize", () => store.minimize(id)),
  );
});

/**
 * Maximizes the window, or restores a maximized one, and announces it (`labels.maximized`,
 * `labels.restored`). Its default label follows: `labels.maximize` or `labels.restore`.
 */
export const Maximize = forwardRef<HTMLElement, WindowButtonProps>(function Maximize(props, ref) {
  const { labels, store, announce } = useManagerContext("Window.Maximize");
  return useWindowButton(
    "Window.Maximize",
    props,
    ref,
    (state) => (state.stage === "maximized" ? labels.restore : labels.maximize),
    (id) => runAndAnnounce(store, labels, announce, id, "maximize", () => store.toggleMaximize(id)),
  );
});

/** Puts the window in `zone` (a half or a quarter of the surface), and announces it (`labels.snapped`). */
export const Snap = forwardRef<HTMLElement, WindowSnapProps>(function Snap(
  { zone, ...props },
  ref,
) {
  const { labels, store, announce } = useManagerContext("Window.Snap");
  return useWindowButton(
    "Window.Snap",
    props,
    ref,
    () => labels.snap(zone),
    (id) => runAndAnnounce(store, labels, announce, id, "snap", () => store.snap(id, zone)),
  );
});

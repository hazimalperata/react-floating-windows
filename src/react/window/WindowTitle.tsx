import { forwardRef, useId } from "react";
import { useWindowContext, useWindowPartState, type WindowPartState } from "../context";
import { useRenderElement, type PartProps } from "../render";
import { useIsomorphicLayoutEffect } from "../useIsomorphicLayoutEffect";
import { stateAttributes } from "./attributes";

export type WindowTitleProps = PartProps<WindowPartState>;

/** The window's visible title; the frame takes its accessible name from it. */
export const Title = forwardRef<HTMLElement, WindowTitleProps>(function Title(props, ref) {
  const { id, setTitleId } = useWindowContext("Window.Title");
  const state = useWindowPartState(id);
  const generated = useId();
  const titleId = props.id ?? generated;

  useIsomorphicLayoutEffect(() => {
    setTitleId(titleId);
    // Only while it is still ours: when another title took over, the frame keeps that one.
    return () => setTitleId((current) => (current === titleId ? undefined : current));
  }, [setTitleId, titleId]);

  return useRenderElement("div", { ...props, ref }, state, {
    props: { id: titleId },
    dataAttributes: stateAttributes(state),
  });
});

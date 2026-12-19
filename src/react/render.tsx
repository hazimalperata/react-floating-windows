import {
  cloneElement,
  createElement,
  isValidElement,
  useCallback,
  version,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type Ref,
} from "react";

/** What a part hands to `render` or to the element: DOM props plus the merged ref. */
export type HTMLProps = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement>;
  [attribute: `data-${string}`]: string | undefined;
};

/** The props every part accepts on top of its element's own. */
export type PartProps<State, Tag extends "div" | "button" = "div"> = Omit<
  ComponentPropsWithoutRef<Tag>,
  "className" | "style"
> & {
  className?: string | ((state: State) => string);
  style?: CSSProperties | ((state: State) => CSSProperties);
  render?: ReactElement | ((props: HTMLProps, state: State) => ReactElement);
};

type Own = {
  /** The part's own ref (the element it needs to measure or focus). */
  ref?: Ref<HTMLElement>;
  /** The part's props: handlers, ARIA, and the inline styles it needs to function. */
  props: HTMLProps;
  /** `true` is an empty attribute, `false` and `undefined` leave it out. */
  dataAttributes: Record<string, string | boolean | undefined>;
  /** Applied after the consumer's style, for properties a consumer must not override. */
  lockedStyle?: CSSProperties;
};

type AnyProps = Record<string, unknown>;

function setRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === "function") ref(value);
  else if (ref !== null && ref !== undefined) (ref as { current: T | null }).current = value;
}

function mergeRefs(refs: (Ref<HTMLElement> | undefined)[]) {
  return (node: HTMLElement | null) => {
    for (const ref of refs) setRef(ref, node);
  };
}

/** `override` wins; handlers of the same name both run, `override`'s first. */
function mergeProps(base: AnyProps, override: AnyProps): AnyProps {
  const merged: AnyProps = { ...base };
  for (const key of Object.keys(override)) {
    const next = override[key];
    const previous = base[key];
    if (key === "style") {
      merged.style = { ...(previous as object | undefined), ...(next as object | undefined) };
    } else if (
      typeof next === "function" &&
      typeof previous === "function" &&
      /^on[A-Z]/.test(key)
    ) {
      merged[key] = (event: { defaultPrevented?: boolean } | undefined) => {
        (next as (event: unknown) => void)(event);
        if (event?.defaultPrevented !== true) (previous as (event: unknown) => void)(event);
      };
    } else if (next !== undefined) {
      merged[key] = next;
    }
  }
  return merged;
}

function elementRef(element: ReactElement): Ref<HTMLElement> | undefined {
  const props = element.props as AnyProps;
  if ("ref" in props) return props.ref as Ref<HTMLElement>;
  // React 19 warns on reading `element.ref`, and it moved to props there.
  if (Number.parseInt(version, 10) < 19) return (element as { ref?: Ref<HTMLElement> }).ref;
  return undefined;
}

export function useRenderElement<State, Tag extends "div" | "button" = "div">(
  tag: Tag,
  props: PartProps<State, Tag> & { ref?: Ref<HTMLElement> | null },
  state: State,
  own: Own,
): ReactElement {
  const {
    className,
    style,
    render,
    ref: consumerRef,
    ...rest
  } = props as PartProps<State, Tag> & {
    ref?: Ref<HTMLElement> | null;
  };
  const replacement = isValidElement(render) ? render : null;
  const replacementRef = replacement === null ? undefined : elementRef(replacement);
  const ownRef = own.ref;
  const mergedRef = useCallback(
    (node: HTMLElement | null) =>
      mergeRefs([ownRef, consumerRef ?? undefined, replacementRef])(node),
    [ownRef, consumerRef, replacementRef],
  );

  const attributes: AnyProps = {};
  for (const [name, value] of Object.entries(own.dataAttributes)) {
    if (value === true) attributes[name] = "";
    else if (typeof value === "string") attributes[name] = value;
  }

  const { style: ownStyle, ...ownProps } = own.props as AnyProps;
  const resolvedClassName = typeof className === "function" ? className(state) : className;
  const resolvedStyle = typeof style === "function" ? style(state) : style;

  let merged = mergeProps({ ...ownProps, ...attributes }, rest);
  if (resolvedClassName !== undefined) merged.className = resolvedClassName;
  if (replacement !== null) {
    // Its ref is merged above and its style below.
    const replacementProps: AnyProps = { ...(replacement.props as AnyProps) };
    delete replacementProps.ref;
    delete replacementProps.style;
    merged = mergeProps(merged, replacementProps);
  }

  // The part's style, then the consumer's prop, then the render element's, then the locked ones.
  const finalStyle = {
    ...(ownStyle as CSSProperties | undefined),
    ...resolvedStyle,
    ...(replacement === null ? undefined : (replacement.props as { style?: CSSProperties }).style),
    ...own.lockedStyle,
  };
  if (Object.keys(finalStyle).length > 0) merged.style = finalStyle;
  else delete merged.style;
  merged.ref = mergedRef;

  if (replacement !== null) return cloneElement(replacement, merged);
  if (typeof render === "function") return render(merged as HTMLProps, state);
  return createElement(tag, merged);
}

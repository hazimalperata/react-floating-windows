import {
  cloneElement,
  createElement,
  isValidElement,
  useMemo,
  version,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type Ref,
  type RefCallback,
} from "react";

/**
 * The props a part hands to a `render` function, and to the element it renders: DOM props,
 * the part's data attributes, and one merged ref. Spread them onto the element you return. The
 * ref is a callback, which a `<button>`, an `<a>` or an `<input>` accepts as it is.
 */
export type RenderProps = HTMLAttributes<HTMLElement> & {
  ref?: RefCallback<HTMLElement>;
  /** Set by the button parts. */
  type?: "button";
  [attribute: `data-${string}`]: string | undefined;
};

/** The props every part accepts on top of its element's own. */
export type PartProps<State, Tag extends "div" | "button" = "div"> = Omit<
  ComponentPropsWithoutRef<Tag>,
  "className" | "style"
> & {
  className?: string | ((state: State) => string);
  style?: CSSProperties | ((state: State) => CSSProperties);
  /**
   * Another element in place of the part's own: an element, which gets the part's props merged
   * in, or a function of the props and the window's state. A component given here must pass its
   * ref and props on to the element it renders.
   */
  render?: ReactElement | ((props: RenderProps, state: State) => ReactElement);
};

type Own = {
  /** The part's own ref (the element it needs to measure or focus). */
  ref?: Ref<HTMLElement>;
  /** The part's props: handlers, ARIA, and the inline styles it needs to function. */
  props: Omit<RenderProps, "ref">;
  /** `true` is an empty attribute, `false` and `undefined` leave it out. */
  dataAttributes: Record<string, string | boolean | undefined>;
  /** Applied after the consumer's style, for properties a consumer must not override. */
  lockedStyle?: CSSProperties;
};

type AnyProps = Record<string, unknown>;

const isReact19 = Number.parseInt(version, 10) >= 19;

type MergedRef = (node: HTMLElement | null) => void | (() => void);

/**
 * One callback ref for several. React 19 runs a cleanup a ref callback returned and then
 * does not call the ref with `null`; React 18 ignores the returned function and calls the
 * ref with `null` and warns in development if a ref returns a function. The merged ref serves
 * both: on 19 it returns a cleanup, on 18 it returns nothing, and it also detaches when
 * called with `null`. Whichever comes first does the work and clears the
 * state, so nothing runs twice, and a ref that returned a cleanup never sees `null`.
 */
function createMergedRef(refs: (Ref<HTMLElement> | null | undefined)[]): MergedRef {
  let detach: (() => void) | null = null;
  const run = () => {
    const current = detach;
    detach = null;
    current?.();
  };
  return (node) => {
    if (node === null) {
      run();
      return;
    }
    run();
    const undoers: (() => void)[] = [];
    for (const ref of refs) {
      if (typeof ref === "function") {
        const cleanup = ref(node);
        undoers.push(typeof cleanup === "function" ? cleanup : () => ref(null));
      } else if (ref !== null && ref !== undefined) {
        (ref as { current: HTMLElement | null }).current = node;
        undoers.push(() => {
          (ref as { current: HTMLElement | null }).current = null;
        });
      }
    }
    detach = () => {
      for (const undo of undoers) undo();
    };
    return isReact19 ? run : undefined;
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
  // React 18 keeps the ref on the element; in development its props even carry a getter
  // named `ref` that warns when read. React 19 moved it to props and warns on `element.ref`.
  if (!isReact19) return (element as { ref?: Ref<HTMLElement> }).ref;
  return (element.props as { ref?: Ref<HTMLElement> }).ref;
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
  const mergedRef = useMemo(
    () => createMergedRef([ownRef, consumerRef, replacementRef]),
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
  let classNames = resolvedClassName;
  if (replacement !== null) {
    // Its ref is merged above; its style and className are combined below.
    const replacementProps: AnyProps = { ...(replacement.props as AnyProps) };
    delete replacementProps.ref;
    delete replacementProps.style;
    delete replacementProps.className;
    merged = mergeProps(merged, replacementProps);
    const elementClass = (replacement.props as { className?: string }).className;
    classNames = [elementClass, resolvedClassName].filter(Boolean).join(" ") || undefined;
  }
  if (classNames !== undefined) merged.className = classNames;
  // The state attributes are the library's contract: a consumer's data-* of the same name
  // loses, also when the library leaves the attribute out.
  for (const name of Object.keys(own.dataAttributes)) {
    if (name in attributes) merged[name] = attributes[name];
    else delete merged[name];
  }

  // The part's style, then the render element's, then the consumer's prop, then the locked ones.
  const finalStyle = {
    ...(ownStyle as CSSProperties | undefined),
    ...(replacement === null ? undefined : (replacement.props as { style?: CSSProperties }).style),
    ...resolvedStyle,
    ...own.lockedStyle,
  };
  if (Object.keys(finalStyle).length > 0) merged.style = finalStyle;
  else delete merged.style;
  merged.ref = mergedRef;

  if (replacement !== null) return cloneElement(replacement, merged);
  if (typeof render === "function") return render(merged as RenderProps, state);
  return createElement(tag, merged);
}

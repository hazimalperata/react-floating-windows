import { forwardRef } from "react";
import { describe, expect, test, vi } from "vitest";
import { useRenderElement, type PartProps } from "../../src/react/render";
import { failOnConsoleError, renderApp } from "./helpers";

failOnConsoleError();

type State = { open: boolean };

type TestPartProps = PartProps<State> & { ownClick?: () => void; open?: boolean; hidden?: boolean };

// A part built the way the library's own parts are.
const TestPart = forwardRef<HTMLElement, TestPartProps>(function TestPart(
  { ownClick, open = false, hidden = false, ...props },
  ref,
) {
  const state = { open };
  return useRenderElement("div", { ...props, ref }, state, {
    props: { onClick: ownClick, "data-own": "yes" },
    dataAttributes: { "data-open": open, "data-hidden": hidden, "data-stage": "normal" },
  });
});

describe("useRenderElement", () => {
  test("renders the tag by default and applies the part's own props", async () => {
    const screen = await renderApp(<TestPart data-testid="p">hello</TestPart>);
    const element = screen.getByTestId("p").element();
    expect(element.tagName).toBe("DIV");
    expect(element.getAttribute("data-own")).toBe("yes");
    expect(element.textContent).toBe("hello");
  });

  test("render as an element replaces the tag and keeps the part's props", async () => {
    const screen = await renderApp(
      <TestPart data-testid="p" render={<section id="mine" />}>
        hello
      </TestPart>,
    );
    const element = screen.getByTestId("p").element();
    expect(element.tagName).toBe("SECTION");
    expect(element.id).toBe("mine");
    expect(element.getAttribute("data-own")).toBe("yes");
    expect(element.textContent).toBe("hello");
  });

  test("render as a function receives the merged props and the state", async () => {
    const seen = vi.fn();
    const screen = await renderApp(
      <TestPart
        data-testid="p"
        open
        render={(props, state) => {
          seen(state);
          return <article {...props} data-from="fn" />;
        }}
      />,
    );
    const element = screen.getByTestId("p").element();
    expect(element.tagName).toBe("ARTICLE");
    expect(element.getAttribute("data-from")).toBe("fn");
    expect(element.getAttribute("data-own")).toBe("yes");
    expect(seen).toHaveBeenCalledWith({ open: true });
  });

  test("className and style as functions receive the state", async () => {
    const screen = await renderApp(
      <TestPart
        data-testid="p"
        open
        className={(state) => (state.open ? "is-open" : "is-closed")}
        style={(state) => ({ opacity: state.open ? 0.5 : 1 })}
      />,
    );
    const element = screen.getByTestId("p").element();
    expect(element.className).toBe("is-open");
    expect((element as HTMLElement).style.opacity).toBe("0.5");
  });

  test("the consumer's onClick runs first, then the part's", async () => {
    const order: string[] = [];
    const screen = await renderApp(
      <TestPart
        data-testid="p"
        onClick={() => order.push("consumer")}
        ownClick={() => order.push("part")}
      >
        click
      </TestPart>,
    );
    await screen.getByTestId("p").click();
    expect(order).toEqual(["consumer", "part"]);
  });

  test("the part's onClick is skipped when the consumer prevents default", async () => {
    const part = vi.fn();
    const screen = await renderApp(
      <TestPart data-testid="p" onClick={(event) => event.preventDefault()} ownClick={part}>
        click
      </TestPart>,
    );
    await screen.getByTestId("p").click();
    expect(part).not.toHaveBeenCalled();
  });

  test("the consumer's ref and the part's ref both receive the element", async () => {
    let own: HTMLElement | null = null;
    let consumer: HTMLElement | null = null;
    const Wrapped = forwardRef<HTMLElement, PartProps<State>>(function Wrapped(props, ref) {
      return useRenderElement(
        "div",
        { ...props, ref },
        { open: false },
        {
          ref: (node: HTMLElement | null) => {
            own = node;
          },
          props: {},
          dataAttributes: {},
        },
      );
    });
    const screen = await renderApp(
      <Wrapped
        data-testid="p"
        ref={(node: HTMLElement | null) => {
          consumer = node;
        }}
      />,
    );
    const element = screen.getByTestId("p").element();
    expect(own).toBe(element);
    expect(consumer).toBe(element);
  });

  test("the ref on a render element is kept too", async () => {
    const mine: { current: HTMLElement | null } = { current: null };
    const screen = await renderApp(<TestPart data-testid="p" render={<section ref={mine} />} />);
    expect(mine.current).toBe(screen.getByTestId("p").element());
  });

  test("a boolean data attribute is an empty value when true and absent when false", async () => {
    const screen = await renderApp(<TestPart data-testid="p" open hidden={false} />);
    const element = screen.getByTestId("p").element();
    expect(element.getAttribute("data-open")).toBe("");
    expect(element.hasAttribute("data-hidden")).toBe(false);
    expect(element.getAttribute("data-stage")).toBe("normal");
  });
});

import type { RefCallback } from "react";
import { describe, expect, expectTypeOf, it } from "vitest";
import { Window, type RenderProps } from "../../src";

// What is checked here is that these compile: `pnpm typecheck` covers the tests. A render
// function is the documented way to use another element, so its props must spread onto the
// elements people use for each part without a cast.
describe("the props a render function receives", () => {
  it("spread onto a button, an anchor and an input, as the part passes them", () => {
    const parts = [
      <Window.Close key="button" render={(props) => <button {...props} />} />,
      <Window.Trigger
        key="anchor"
        windowId="a"
        render={(props) => <a href="/notes" {...props} />}
      />,
      <Window.Minimize key="input" render={(props) => <input {...props} />} />,
    ];
    expect(parts).toHaveLength(3);
  });

  it("are RenderProps, whose ref is a callback any element type accepts", () => {
    expectTypeOf<RenderProps["ref"]>().toEqualTypeOf<RefCallback<HTMLElement> | undefined>();
    const toButton = (props: RenderProps) => <button {...props} />;
    const toAnchor = (props: RenderProps) => <a href="/notes" {...props} />;
    const toInput = (props: RenderProps) => <input {...props} />;
    expectTypeOf(toButton).parameter(0).toEqualTypeOf<RenderProps>();
    expect([toAnchor, toInput]).toHaveLength(2);
  });
});

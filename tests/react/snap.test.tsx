import { describe, expect, test, vi } from "vitest";
import { WindowManager } from "../../src";
import { Win, boxIn, dragBy, frameOf, rectOf, renderOwned } from "./desk";
import { failOnConsoleError } from "./helpers";

failOnConsoleError();

const preview = () => document.querySelector<HTMLElement>('[data-testid="preview"]');
const previewOrFail = () => {
  const node = preview();
  if (node === null) throw new Error("no snap preview");
  return node;
};

/** The preview sits in the manager's surface, wherever the consumer renders it. */
function Preview() {
  return <WindowManager.SnapPreview data-testid="preview" />;
}

const FROM = { x: 150, y: 110 };

describe("the preview", () => {
  test("shows the left half near the left edge, follows the pointer away, and a release snaps", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" />
        <Preview />
      </>,
      { snap: { zones: true } },
    );
    expect(preview()).toBeNull();

    const p = await dragBy("a", boundary(), FROM, { x: 8, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    expect(previewOrFail().getAttribute("data-zone")).toBe("left");
    expect(previewOrFail().getAttribute("aria-hidden")).toBe("true");
    expect(boxIn(boundary(), previewOrFail())).toEqual({ x: 0, y: 0, width: 400, height: 600 });

    // Away from every zone the preview goes.
    p.move({ x: 300, y: 300 });
    await vi.waitFor(() => expect(preview()).toBeNull());

    // Back in the zone, then released.
    p.move({ x: 8, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    p.up();
    await vi.waitFor(() => expect(preview()).toBeNull());
    expect(store.getSnapshot().windows.a).toMatchObject({ stage: "snapped", zone: "left" });
    expect(rectOf(store, "a")).toEqual({ x: 0, y: 0, width: 400, height: 600 });
  });

  test("a half previews the space the line leaves, and lands there", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" />
        <Win id="b" defaultPosition={{ x: 450, y: 50 }} />
        <Preview />
      </>,
      { snap: { zones: true } },
    );
    store.snap("a", "left");
    store.setZoneSplit({ x: 0.6 });
    await vi.waitFor(() =>
      expect(rectOf(store, "a")).toEqual({ x: 0, y: 0, width: 480, height: 600 }),
    );

    const p = await dragBy("b", boundary(), { x: 500, y: 60 }, { x: 792, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    expect(previewOrFail().getAttribute("data-zone")).toBe("right");
    expect(boxIn(boundary(), previewOrFail())).toEqual({ x: 480, y: 0, width: 320, height: 600 });
    p.up();
    await vi.waitFor(() => expect(preview()).toBeNull());
    expect(store.getSnapshot().windows.b).toMatchObject({ stage: "snapped", zone: "right" });
    expect(rectOf(store, "b")).toEqual({ x: 480, y: 0, width: 320, height: 600 });
  });

  test("a lone half dragged to the other side previews the reset line, not the old one", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" />
        <Preview />
      </>,
      { snap: { zones: true } },
    );
    store.snap("a", "left");
    store.setZoneSplit({ x: 0.6 });
    await vi.waitFor(() =>
      expect(rectOf(store, "a")).toEqual({ x: 0, y: 0, width: 480, height: 600 }),
    );

    const p = await dragBy("a", boundary(), { x: 100, y: 15 }, { x: 792, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    expect(previewOrFail().getAttribute("data-zone")).toBe("right");
    expect(boxIn(boundary(), previewOrFail())).toEqual({ x: 400, y: 0, width: 400, height: 600 });
    p.up();
    await vi.waitFor(() => expect(preview()).toBeNull());
    expect(store.getSnapshot().windows.a).toMatchObject({ stage: "snapped", zone: "right" });
    expect(rectOf(store, "a")).toEqual({ x: 400, y: 0, width: 400, height: 600 });
    expect(store.getSnapshot().zoneSplit.x).toBe(0.5);
  });

  test("the top edge offers maximize with the whole boundary", async () => {
    const { boundary } = await renderOwned(
      <>
        <Win id="a" />
        <Preview />
      </>,
      { snap: { zones: true } },
    );
    const p = await dragBy("a", boundary(), FROM, { x: 400, y: 4 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    expect(previewOrFail().getAttribute("data-zone")).toBe("maximize");
    expect(boxIn(boundary(), previewOrFail())).toEqual({ x: 0, y: 0, width: 800, height: 600 });
    p.up();
    await vi.waitFor(() => expect(preview()).toBeNull());
  });

  test("a corner is a quarter, and moving between zones keeps the same element", async () => {
    const { boundary } = await renderOwned(
      <>
        <Win id="a" />
        <Preview />
      </>,
      { snap: { zones: true } },
    );
    const p = await dragBy("a", boundary(), FROM, { x: 790, y: 20 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    const element = previewOrFail();
    expect(element.getAttribute("data-zone")).toBe("top-right");
    expect(boxIn(boundary(), element)).toEqual({ x: 400, y: 0, width: 400, height: 300 });

    p.move({ x: 790, y: 300 });
    await vi.waitFor(() => expect(element.getAttribute("data-zone")).toBe("right"));
    expect(preview()).toBe(element);
    expect(boxIn(boundary(), element)).toEqual({ x: 400, y: 0, width: 400, height: 600 });
    p.up();
  });

  test("it stacks above every other window and below the dragged one", async () => {
    const { boundary } = await renderOwned(
      <>
        <Win id="a" defaultPosition={{ x: 20, y: 40 }} />
        <Win id="b" defaultPosition={{ x: 200, y: 40 }} />
        <Win id="c" defaultPosition={{ x: 380, y: 40 }} />
        <Preview />
      </>,
      { snap: { zones: true } },
    );
    // `b` is dragged and is raised by the press; `a` and `c` are the others.
    const p = await dragBy("b", boundary(), { x: 250, y: 50 }, { x: 8, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    const z = (element: HTMLElement) => Number(getComputedStyle(element).zIndex);
    expect(z(previewOrFail())).toBeGreaterThan(z(frameOf("a")));
    expect(z(previewOrFail())).toBeGreaterThan(z(frameOf("c")));
    expect(z(previewOrFail())).toBeLessThan(z(frameOf("b")));
    p.up();
  });

  test("its position and pointer behaviour are locked against a consumer's style", async () => {
    const { boundary } = await renderOwned(
      <>
        <Win id="a" />
        <WindowManager.SnapPreview
          data-testid="preview"
          style={{
            position: "fixed",
            left: 99,
            top: 99,
            width: 1,
            height: 1,
            pointerEvents: "auto",
          }}
        />
      </>,
      { snap: { zones: true } },
    );
    await dragBy("a", boundary(), FROM, { x: 8, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    const style = getComputedStyle(previewOrFail());
    expect(style.position).toBe("absolute");
    expect(style.pointerEvents).toBe("none");
    expect(boxIn(boundary(), previewOrFail())).toEqual({ x: 0, y: 0, width: 400, height: 600 });
  });

  test("without zones, no preview ever renders", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" />
        <Preview />
      </>,
      { snap: { edges: true } },
    );
    const p = await dragBy("a", boundary(), FROM, { x: 8, y: 300 }, { x: 400, y: 4 });
    expect(preview()).toBeNull();
    p.up();
    expect(preview()).toBeNull();
    expect(store.getSnapshot().windows.a?.stage).toBe("normal");
  });
});

describe("snapping to other windows and per-window control", () => {
  test("a window dragged within 5 px of another's edge ends flush with it", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" />
        <Win
          id="b"
          defaultPosition={{ x: 500, y: 100 }}
          defaultSize={{ width: 200, height: 200 }}
        />
      </>,
      { snap: { windows: true } },
    );
    // a's right edge would land at 497, 3 px short of b's left edge at 500.
    const p = await dragBy("a", boundary(), FROM, { x: 247, y: 110 });
    p.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    expect(rectOf(store, "a").x + rectOf(store, "a").width).toBe(rectOf(store, "b").x);
  });

  test("a per-window snap={false} turns snapping off for that window only", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" defaultPosition={{ x: 20, y: 300 }} defaultSize={{ width: 200, height: 150 }} />
        <Win
          id="b"
          snap={false}
          defaultPosition={{ x: 400, y: 20 }}
          defaultSize={{ width: 200, height: 150 }}
        />
        <Preview />
      </>,
      { snap: { zones: true, windows: true } },
    );
    // `b` lands 10 px from the left edge and 10 px from `a`'s left edge, both inside the
    // threshold: with snapping on it would be pulled to 0 or 20.
    const q = await dragBy("b", boundary(), { x: 450, y: 30 }, { x: 60, y: 200 });
    expect(preview()).toBeNull();
    q.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    expect(rectOf(store, "b").x).toBe(10);

    // To the left edge: no zone, and a release leaves it a normal window.
    const r = await dragBy("b", boundary(), { x: 60, y: 200 }, { x: 8, y: 200 });
    expect(preview()).toBeNull();
    r.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    expect(store.getSnapshot().windows.b?.stage).toBe("normal");

    // The same drag with `a` offers the zone.
    const p = await dragBy("a", boundary(), { x: 70, y: 310 }, { x: 8, y: 300 });
    await vi.waitFor(() => expect(preview()).not.toBeNull());
    expect(previewOrFail().getAttribute("data-zone")).toBe("left");
    p.up();
  });

  test("snap={false} also keeps a window from snapping to its neighbours", async () => {
    const { boundary, store } = await renderOwned(
      <>
        <Win id="a" snap={false} />
        <Win
          id="b"
          defaultPosition={{ x: 500, y: 100 }}
          defaultSize={{ width: 200, height: 200 }}
        />
      </>,
      { snap: { windows: true } },
    );
    const p = await dragBy("a", boundary(), FROM, { x: 247, y: 110 });
    p.up();
    await vi.waitFor(() => expect(store.getSnapshot().gesture).toBeNull());
    expect(rectOf(store, "a").x).toBe(197);
  });
});

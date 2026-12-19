import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";

test("renders to a string on the server", () => {
  expect(renderToString(<p>hi</p>)).toContain("hi");
});

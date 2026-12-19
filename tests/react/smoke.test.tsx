import { expect, test } from "vitest";
import { render } from "vitest-browser-react";

test("renders in a real browser", async () => {
  const screen = await render(<button>hi</button>);
  await expect.element(screen.getByRole("button", { name: "hi" })).toBeVisible();
});

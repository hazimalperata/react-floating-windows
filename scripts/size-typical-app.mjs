// Not run: the entry of the "typical app" size check in .size-limit.json. It imports what an
// app usually uses, by name, from the built React entry and uses each, so the measured size is
// what such an app pays after tree shaking. A regression in tree shaking shows here first.
import { createElement as h } from "react";
import { Window, WindowManager, useWindow, useWindowManager, useWindows } from "../dist/index.js";

function Taskbar() {
  const store = useWindowManager();
  return h(
    "nav",
    null,
    useWindows().map((win) =>
      h("button", { key: win.id, type: "button", onClick: () => store.open(win.id) }, win.title),
    ),
  );
}

function Status() {
  const win = useWindow();
  return h("p", null, win.stage);
}

function Notes() {
  return h(
    Window.Root,
    { id: "notes", title: "Notes", defaultOpen: true },
    h(Window.Trigger, null, "Open notes"),
    h(
      Window.Frame,
      null,
      h(
        Window.TitleBar,
        null,
        h(Window.Title, null, "Notes"),
        h(Window.Minimize, null, "_"),
        h(Window.Maximize, null, "□"),
        h(Window.Close, null, "×"),
      ),
      h(Status),
      h(Window.ResizeHandle, { direction: "se" }),
    ),
  );
}

export function App() {
  return h(
    WindowManager.Root,
    { snap: { zones: true } },
    h(WindowManager.Boundary, { style: { width: "100%", height: "100%" } }, h(Notes)),
    h(WindowManager.SnapPreview),
    h(Taskbar),
  );
}

import "@fontsource-variable/pixelify-sans";
import "@fontsource/silkscreen";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./css/base.css";
import "./css/chrome.css";
import "./css/content.css";
import "./css/stage.css";
import "./css/skins.css";
import "./css/phone.css";

import { useEffect, useState, type ReactNode } from "react";
import { Window, WindowManager, useWindow, useWindowManager } from "react-floating-windows";
import { motionEnabled, useMotionEnabled } from "../useMotionEnabled";
import { CoachMark } from "./CoachMark";
import { DeskWindow } from "./DeskWindow";
import { ControlIcon } from "./Icons";
import { Dock } from "./Dock";
import { MenuBar } from "./MenuBar";
import { markReady } from "./fx";
import { RENDER_ORDER, desktopStart, type SectionId } from "./sections";
import { useIsPhone } from "./useIsPhone";
import { About } from "./windows/About";
import { CodeWin } from "./windows/CodeWin";
import { Features } from "./windows/Features";
import { Keyboard } from "./windows/Keyboard";
import { Skins } from "./windows/Skins";
import { Snap } from "./windows/Snap";
import { Stack } from "./windows/Stack";
import { Welcome } from "./windows/Welcome";

const CONTENT: Record<SectionId, ReactNode> = {
  welcome: <Welcome />,
  features: <Features />,
  skins: <Skins />,
  keyboard: <Keyboard />,
  snap: <Snap />,
  code: <CodeWin />,
  stack: <Stack />,
  about: <About />,
};

/** Shown only while the small window is snapped or maximized: the way back. */
function RestoreButton() {
  const win = useWindow();
  if (win.stage === "normal") return null;
  return (
    <button type="button" className="bar-btn bar-restore" data-no-drag="" aria-label="Restore" onClick={() => win.restore()}>
      <ControlIcon path="M2.5 4.5h5v5h-5zM4.5 4.5v-2h5v5h-2" />
    </button>
  );
}

function DragMeBody() {
  const win = useWindow();
  return (
    <p className="dragme">
      {win.stage === "normal"
        ? "A real window. Drag me by the title bar to a side edge and I snap to a half."
        : "Snapped. Use Restore in my title bar to put me back."}
    </p>
  );
}

/** On a phone: the first window fills the desk, and a small extra one floats above it. */
function PhoneStart() {
  const store = useWindowManager();
  useEffect(() => {
    const start = () => {
      const win = store.getSnapshot().windows.welcome;
      if (!win?.placed) return false;
      if (win.stage !== "maximized") store.maximize("welcome");
      return true;
    };
    if (start()) return;
    const unsubscribe = store.subscribe(() => {
      if (start()) unsubscribe();
    });
    return unsubscribe;
  }, [store]);
  return (
    <Window.Root
      id="dragme"
      title="Drag me"
      defaultOpen
      alwaysOnTop
      defaultPosition={{ x: "22%", y: "37%" }}
      defaultSize={{ width: 236, height: 132 }}
      minSize={{ width: 120, height: 80 }}
    >
      <Window.Frame className="win">
        <div className="win-inner">
          <div className="win-face">
            <Window.TitleBar className="bar">
              <Window.Title className="bar-title">Drag me</Window.Title>
              <RestoreButton />
            </Window.TitleBar>
            <DragMeBody />
          </div>
        </div>
        <Window.ResizeHandle direction="bottom-right" />
      </Window.Frame>
    </Window.Root>
  );
}

export function App() {
  const phone = useIsPhone();
  const motion = useMotionEnabled();
  const [boot, setBoot] = useState<"run" | "done">(() => (motionEnabled() ? "run" : "done"));

  useEffect(() => {
    document.title = "react-floating-windows · Desktop";
  }, []);

  useEffect(() => {
    if (!motion) setBoot("done");
  }, [motion]);

  // Boot takes about 1.1 s and any pointer press or key skips it.
  useEffect(() => {
    if (boot !== "run") return;
    const skip = () => {
      markReady();
      setBoot("done");
    };
    const timer = window.setTimeout(skip, 1100);
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, [boot]);

  const ready = boot === "done";
  const [start] = useState(() => desktopStart(window.innerWidth, window.innerHeight - 40 - 78));

  return (
    <WindowManager.Root
      key={phone ? "phone" : "desk"}
      snap={{ zones: true, edges: !phone, windows: !phone }}
      persist={phone ? undefined : { key: "rfw-lab-d1:desk", version: 1 }}
    >
      <div className="shell" data-boot={boot} data-phone={phone ? "" : undefined}>
        <MenuBar phone={phone} />
        <WindowManager.Boundary className="desk">
          <WindowManager.SnapPreview className="preview" />
        </WindowManager.Boundary>
        <Dock phone={phone} />
      </div>
      {ready
        ? RENDER_ORDER.map((id) => (
            <DeskWindow key={id} id={id} phone={phone} rect={start[id]} extra={id === "welcome" && !phone ? <CoachMark /> : null}>
              {CONTENT[id]}
            </DeskWindow>
          ))
        : null}
      {ready && phone ? <PhoneStart /> : null}
    </WindowManager.Root>
  );
}

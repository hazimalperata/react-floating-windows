import "@fontsource-variable/pixelify-sans";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./css/base.css";
import "./css/chrome.css";
import "./css/content.css";
import "./css/stage.css";
import "./css/skins.css";
import "./css/phone.css";

import { useEffect, useState, type ReactNode } from "react";
import { Window, WindowManager, useWindowManager } from "react-floating-windows";
import { motionEnabled, useMotionEnabled } from "../useMotionEnabled";
import { CoachMark } from "./CoachMark";
import { DeskWindow } from "./DeskWindow";
import { CONTROL_PATHS, ControlIcon } from "./Icons";
import { Dock } from "./Dock";
import { MenuBar } from "./MenuBar";
import { markReady } from "./fx";
import { RENDER_ORDER, type SectionId } from "./sections";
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
      defaultPosition={{ x: "56%", y: "66%" }}
      defaultSize={{ width: 150, height: 112 }}
      minSize={{ width: 120, height: 80 }}
    >
      <Window.Frame className="win">
        <div className="win-inner">
          <div className="win-face">
            <Window.TitleBar className="bar">
              <Window.Title className="bar-title">Drag me</Window.Title>
              <Window.Close className="bar-btn bar-close">
                <ControlIcon path={CONTROL_PATHS.close} />
              </Window.Close>
            </Window.TitleBar>
            <p className="dragme">A real window. Drag it to a side edge to snap.</p>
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
            <DeskWindow key={id} id={id} phone={phone} extra={id === "welcome" && !phone ? <CoachMark /> : null}>
              {CONTENT[id]}
            </DeskWindow>
          ))
        : null}
      {ready && phone ? <PhoneStart /> : null}
    </WindowManager.Root>
  );
}

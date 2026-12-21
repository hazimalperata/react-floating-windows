import type { ComponentType } from "react";
import Basic from "../../../examples/basic";
import ControlledLayout from "../../../examples/controlled-layout";
import KeyboardMenu from "../../../examples/keyboard-menu";
import Manager from "../../../examples/manager";
import Motion from "../../../examples/motion";
import Persist from "../../../examples/persist";
import Styled from "../../../examples/styled";
import Taskbar from "../../../examples/taskbar";
import { about } from "./about";

/**
 * Note: the example stylesheets are global on every page that loads this registry.
 * `examples/styled.css` styles `.window`, `.titlebar`, `.title`, `.close`, `.content`,
 * `.preview` and `.desk`. `examples/motion.css` styles `.motion-window`, `.motion-titlebar`,
 * `.motion-title`, `.motion-content`, `.motion-desk`, `.dock` and `.dock-button`.
 * `examples/taskbar.css` styles `.taskbar` and names that start with `.taskbar-`. The landing
 * page and the 404 page must never load this registry.
 */
/** The examples that run on the pages, by the file name the pages use. They are used as written. */
export const examples: Record<string, ComponentType> = {
  "basic.tsx": Basic,
  "controlled-layout.tsx": ControlledLayout,
  "keyboard-menu.tsx": KeyboardMenu,
  "manager.tsx": Manager,
  "motion.tsx": Motion,
  "persist.tsx": Persist,
  "styled.tsx": Styled,
  "taskbar.tsx": Taskbar,
};

// A new file in examples/ must get its live demo and its entry on the examples page, or the build
// stops here: without this a page would show only the source and nothing would say why.
const onDisk = Object.keys(import.meta.glob("../../../examples/*.tsx")).map((path) =>
  path.slice(path.lastIndexOf("/") + 1),
);
const names = (list: string[]) => [...list].sort().join(", ");
const inRegistry = Object.keys(examples);
const inAbout: string[] = about.map((entry) => entry.file);
const missing = onDisk.filter((file) => !inRegistry.includes(file));
const unknown = inRegistry.filter((file) => !onDisk.includes(file));
const unexplained = onDisk.filter((file) => !inAbout.includes(file));
const stale = inAbout.filter((file) => !onDisk.includes(file));
if (missing.length + unknown.length + unexplained.length + stale.length > 0) {
  throw new Error(
    "examples/*.tsx and the site disagree. " +
      `Not in registry.ts: [${names(missing)}]. In registry.ts but not on disk: [${names(unknown)}]. ` +
      `Not in about.ts: [${names(unexplained)}]. In about.ts but not on disk: [${names(stale)}].`,
  );
}

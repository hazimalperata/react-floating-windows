import type { ComponentType } from "react";
import Basic from "../../../examples/basic";
import ControlledLayout from "../../../examples/controlled-layout";
import KeyboardMenu from "../../../examples/keyboard-menu";
import Manager from "../../../examples/manager";
import Persist from "../../../examples/persist";
import Styled from "../../../examples/styled";
import Taskbar from "../../../examples/taskbar";

/** The examples that run on the pages, by the file name the pages use. They are used as written. */
export const examples: Record<string, ComponentType> = {
  "basic.tsx": Basic,
  "controlled-layout.tsx": ControlledLayout,
  "keyboard-menu.tsx": KeyboardMenu,
  "manager.tsx": Manager,
  "persist.tsx": Persist,
  "styled.tsx": Styled,
  "taskbar.tsx": Taskbar,
};

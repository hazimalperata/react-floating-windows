/**
 * What each example is called and what it shows, in the order of the examples page. The sentences
 * follow how the README introduces each file; nothing is claimed beyond what the file does.
 */
export const about = [
  {
    file: "basic.tsx",
    name: "A window",
    shows: "One window with a title bar, a close button and eight resize handles, and no styles.",
  },
  {
    file: "styled.tsx",
    name: "A styled window",
    shows: "The same window, styled with the data attributes and a snap preview.",
  },
  {
    file: "motion.tsx",
    name: "Motion",
    shows:
      "Windows that fade in and out, shrink into their dock button and grow when maximized, with CSS only.",
  },
  {
    file: "taskbar.tsx",
    name: "A taskbar",
    shows:
      "A desktop with a bar under it. Each button opens its window, brings it forward or minimizes it, and the window shrinks into it.",
  },
  {
    file: "manager.tsx",
    name: "Your own manager",
    shows:
      "A button outside the root opens a window through a manager made with createWindowManager.",
  },
  {
    file: "keyboard-menu.tsx",
    name: "A menu of actions",
    shows: "Buttons for moving, resizing and snapping the window, for people who cannot drag.",
  },
  {
    file: "persist.tsx",
    name: "A saved layout",
    shows: "The arrangement is saved under a key after each change and restored on the next visit.",
  },
  {
    file: "controlled-layout.tsx",
    name: "A layout in your state",
    shows: "The layout is held in your own state with layout and onLayoutChange.",
  },
] as const;

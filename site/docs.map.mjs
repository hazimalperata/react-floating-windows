// Which README sections make which documentation page, in navigation order. The text itself is
// never written here: scripts/generate-docs.mjs reads it from README.md and docs/MIGRATION.md.

/** @typedef {{ slug: string, title: string, description: string, sections: { source: "readme" | "migration", heading: string | null }[], live?: string[], codeOnly?: boolean }} Page */

/** @type {{ pages: Page[], leftOut: string[] }} */
export default {
  pages: [
    {
      slug: "",
      title: "Getting started",
      description: "Install the package, open your first window, and check what it needs.",
      sections: [
        { source: "readme", heading: "Install" },
        { source: "readme", heading: "Quick start" },
        { source: "readme", heading: "Requirements" },
      ],
    },
    {
      slug: "parts",
      title: "Parts",
      description: "The parts of a window and of the manager, the render prop, and button names.",
      sections: [{ source: "readme", heading: "Parts" }],
    },
    {
      slug: "hooks",
      title: "Hooks",
      description: "Read the windows from your own components, or bring your own manager.",
      sections: [{ source: "readme", heading: "Hooks" }],
    },
    {
      slug: "styling",
      title: "Styling",
      description:
        "The library ships no CSS: style the parts through data attributes and variables.",
      sections: [{ source: "readme", heading: "Styling" }],
      live: ["styled.tsx"],
    },
    {
      slug: "motion",
      title: "Motion",
      description:
        "Animate opening, closing, minimizing into a button and maximizing with your own CSS.",
      sections: [{ source: "readme", heading: "Motion" }],
      live: ["motion.tsx"],
    },
    {
      slug: "keyboard",
      title: "Keyboard and accessibility",
      description:
        "Move, resize and switch windows from the keyboard, and what screen readers hear.",
      sections: [{ source: "readme", heading: "Keyboard and accessibility" }],
    },
    {
      slug: "snapping",
      title: "Snapping",
      description: "Snap windows to edges, to each other, to a grid or into zones.",
      sections: [{ source: "readme", heading: "Snapping" }],
    },
    {
      slug: "layout",
      title: "Saving the layout",
      description: "Persist the arrangement to storage, or hold it in your own state.",
      sections: [{ source: "readme", heading: "Saving the layout" }],
    },
    {
      slug: "server-and-core",
      title: "Server rendering and the core",
      description:
        "Use the windows in Next.js and Server Components, or the manager without React.",
      sections: [
        { source: "readme", heading: "Server rendering and Next.js" },
        { source: "readme", heading: "Using the core without React" },
      ],
    },
    {
      slug: "migrating",
      title: "Migrating from react-window-modals",
      description: "Map each export of the 0.x package to its replacement.",
      sections: [{ source: "migration", heading: null }],
      codeOnly: true,
    },
    {
      slug: "limits",
      title: "Known limits",
      description: "What the library does not do yet.",
      sections: [{ source: "readme", heading: "Known limits" }],
    },
  ],
  leftOut: ["What it does", "Contributing", "License", "Migrating from react-window-modals"],
};

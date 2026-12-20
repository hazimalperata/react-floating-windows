import type { Layout } from "react-floating-windows";
import { NUMBERS, SNIPPETS } from "../facts";
import { skinById, type SkinId } from "./skins";

export type SectionId =
  | "hero"
  | "capabilities"
  | "styles"
  | "keyboard"
  | "layout"
  | "taskbar"
  | "stack"
  | "install";

export type Lang = "ts" | "css" | "json" | "md" | "sh";

/** A line of the editor. `key` is stable across edits so a changed token can be told from a new line. */
export type CodeLine = { key: string; text: string; decl?: string };

export type CodeFile = { id: string; name: string; lang: Lang; lines: CodeLine[] };

export type CycleKey = "F6" | "F7" | "F8" | "off";

/** The props the visitor edits with the controls. */
export type Ctl = {
  zones: boolean;
  edges: boolean;
  grid: number;
  minW: number;
  onTop: boolean;
  cycleKey: CycleKey;
};

export const DEFAULT_CTL: Ctl = { zones: true, edges: true, grid: 0, minW: 180, onTop: false, cycleKey: "F6" };

export const MIN_H = 120;

const l = (key: string, text: string, decl?: string): CodeLine => ({ key, text, decl });

export const snapText = (ctl: Ctl) =>
  `{{ zones: ${ctl.zones}, edges: ${ctl.edges}, grid: ${ctl.grid > 0 ? ctl.grid : "null"} }}`;
export const cycleText = (ctl: Ctl) => (ctl.cycleKey === "off" ? "{false}" : `"${ctl.cycleKey}"`);

function hero(ctl: Ctl): CodeFile {
  const lines: CodeLine[] = [
    l("note", "// Panel: the frame, title bar, buttons and resize handle"),
    l("root", "<WindowManager.Root"),
    l("snap", `  snap=${snapText(ctl)}`),
    l("cycle", `  cycleKey=${cycleText(ctl)}`),
    l("root-end", ">"),
    l("boundary", '  <WindowManager.Boundary className="desk" />'),
    l("preview", '  <WindowManager.SnapPreview className="preview" />'),
    l("wroot", '  <Window.Root id="notes" title="Notes" defaultOpen', "notes"),
    l("pos", "    defaultPosition={{ x: LIVE_notes_x, y: LIVE_notes_y }}"),
    l("size", "    defaultSize={{ width: LIVE_notes_w, height: LIVE_notes_h }}"),
    l("min", `    minSize={{ width: ${ctl.minW}, height: ${MIN_H} }}`),
  ];
  if (ctl.onTop) lines.push(l("top", "    alwaysOnTop"));
  lines.push(
    l("wroot-end", "  >"),
    l("panel", '    <Panel title="Notes" />'),
    l("notes-end", "  </Window.Root>"),
  );
  for (const [id, title] of [
    ["files", "Files"],
    ["tasks", "Tasks"],
  ] as const) {
    lines.push(
      l(`${id}-root`, `  <Window.Root id="${id}" title="${title}" defaultOpen`, id),
      l(`${id}-pos`, `    defaultPosition={{ x: LIVE_${id}_x, y: LIVE_${id}_y }}`),
      l(`${id}-size`, `    defaultSize={{ width: LIVE_${id}_w, height: LIVE_${id}_h }}`),
      l(`${id}-gt`, "  >"),
      l(`${id}-panel`, `    <Panel title="${title}" />`),
      l(`${id}-end`, "  </Window.Root>"),
    );
  }
  lines.push(l("root-close", "</WindowManager.Root>"));
  return { id: "hero", name: "hero.tsx", lang: "ts", lines };
}

function capabilities(): CodeFile {
  const lines: CodeLine[] = [
    l("dirs", "const directions = ["),
    l("dirs-a", '  "top", "right", "bottom", "left",'),
    l("dirs-b", '  "top-left", "top-right",'),
    l("dirs-c", '  "bottom-left", "bottom-right",'),
    l("dirs-end", "] as const;"),
    l("map", "{directions.map((direction) => ("),
    l("map-a", "  <Window.ResizeHandle"),
    l("map-b", "    key={direction}"),
    l("map-c", "    direction={direction}"),
    l("map-d", "  />"),
    l("map-end", "))}"),
    l("gap1", ""),
  ];
  for (const id of ["notes", "files", "tasks"]) {
    lines.push(
      l(`${id}-root`, `<Window.Root id="${id}" defaultOpen`, id),
      l(`${id}-pos`, `  defaultPosition={{ x: LIVE_${id}_x, y: LIVE_${id}_y }}`),
      l(`${id}-size`, `  defaultSize={{ width: LIVE_${id}_w, height: LIVE_${id}_h }} />`),
    );
  }
  lines.push(
    l("gap2", ""),
    l("manager", "const manager = useWindowManager();"),
    l("tile", "manager.tile(8);"),
    l("cascade", "manager.cascade();"),
    l("snap-left", 'manager.snap("files", "left");'),
    l("snap-right", 'manager.snap("tasks", "right");'),
  );
  return { id: "capabilities", name: "capabilities.tsx", lang: "ts", lines };
}

const split = (key: string, code: string): CodeLine[] =>
  code.split("\n").map((text, index) => l(`${key}-${index}`, text));

function styles(skin: SkinId): CodeFile {
  const def = skinById(skin);
  return { id: `styles-${skin}`, name: def.file, lang: "css", lines: split(skin, def.css) };
}

function keyboard(ctl: Ctl): CodeFile {
  const lines: CodeLine[] = [
    l("root", "<WindowManager.Root"),
    l("cycle", `  cycleKey=${cycleText(ctl)}`),
    l("labels", "  labels={{"),
    l("moved", "    moved: ({ x, y }) =>"),
    l("moved-a", "      `Moved to ${Math.round(x)}, ${Math.round(y)}`,"),
    l("resized", "    resized: ({ width, height }) =>"),
    l("resized-a", "      `Resized to ${Math.round(width)} by ${Math.round(height)}`,"),
    l("labels-end", "  }}"),
    l("root-end", ">"),
    l("wroot", '  <Window.Root id="notes" title="Notes" defaultOpen>', "notes"),
    l("frame", "    <Window.Frame>"),
    l("bar", "      <Window.TitleBar>"),
    l("bar-a", "        {/* focusable: Tab reaches it, arrows move it */}"),
    l("bar-title", "        <Window.Title>Notes</Window.Title>"),
    l("bar-end", "      </Window.TitleBar>"),
    l("frame-end", "    </Window.Frame>"),
    l("wroot-end", "  </Window.Root>"),
    l("root-close", "</WindowManager.Root>"),
  ];
  return { id: "keyboard", name: "keyboard.tsx", lang: "ts", lines };
}

function layoutTsx(ctl: Ctl): CodeFile {
  const lines: CodeLine[] = [
    l("root", "<WindowManager.Root"),
    l("persist", '  persist={{ key: "my-app:desk" }}'),
    l("snap", `  snap=${snapText(ctl)}`),
    l("change", "  onLayoutChange={(layout) => setLayout(layout)}"),
    l("root-end", ">"),
    l("boundary", '  <WindowManager.Boundary className="desk" />'),
    l("preview", '  <WindowManager.SnapPreview className="preview" />'),
    l("rest", "  {/* every window comes back where it was */}"),
    l("root-close", "</WindowManager.Root>"),
  ];
  return { id: "layout-tsx", name: "layout.tsx", lang: "ts", lines };
}

function layoutJson(layout: Layout | null): CodeFile {
  const lines: CodeLine[] = [];
  if (!layout) return { id: "layout-json", name: "layout.json", lang: "json", lines: [l("none", "{}")] };
  lines.push(l("open", "{"), l("version", `  "version": ${layout.version},`));
  lines.push(l("active", `  "activeId": ${JSON.stringify(layout.activeId)},`));
  lines.push(l("order", `  "order": ${JSON.stringify(layout.order)},`));
  lines.push(l("windows", '  "windows": {'));
  const ids = Object.keys(layout.windows);
  ids.forEach((id, index) => {
    const entry = layout.windows[id]!;
    const rect = {
      x: Math.round(entry.rect.x),
      y: Math.round(entry.rect.y),
      width: Math.round(entry.rect.width),
      height: Math.round(entry.rect.height),
    };
    const body = JSON.stringify({ open: entry.open, rect, stage: entry.stage, zone: entry.zone });
    lines.push(l(`w-${id}`, `    ${JSON.stringify(id)}: ${body}${index < ids.length - 1 ? "," : ""}`));
  });
  lines.push(l("windows-end", "  }"), l("close", "}"));
  return { id: "layout-json", name: "layout.json", lang: "json", lines };
}

function taskbar(): CodeFile {
  return { id: "taskbar", name: "taskbar.tsx", lang: "ts", lines: split("tb", SNIPPETS.taskbar) };
}

function core(output: string): CodeFile {
  const lines = split("core", SNIPPETS.core);
  lines.push(l("core-out", `// logs ${output}`));
  return { id: "core", name: "core.ts", lang: "ts", lines };
}

function stack(): CodeFile {
  const row = (name: string, value: string) => `| ${name.padEnd(18)} | ${value} |`;
  const rows = [
    l("h", "# Fits your stack"),
    l("gap", ""),
    l("head", row("What", "How")),
    l("rule", `| ${"-".repeat(18)} | ${"-".repeat(40)} |`),
    l("react", row("React", NUMBERS.reactVersions)),
    l("rsc", row("Server Components", "parts written directly")),
    l("core", row("Without React", "react-floating-windows/core")),
    l("deps", row("Runtime deps", String(NUMBERS.runtimeDependencies))),
    l("engines", row("Tested in", NUMBERS.engines)),
    l("sizes", row("Size, min + gzip", `${NUMBERS.reactEntryKb} kB React, ${NUMBERS.coreEntryKb} kB core`)),
  ];
  return { id: "stack", name: "stack.md", lang: "md", lines: rows };
}

export type FileContext = {
  ctl: Ctl;
  skin: SkinId;
  sub: string;
  layout: Layout | null;
  coreOutput: string;
};

export function buildFile(section: SectionId, ctx: FileContext): CodeFile | null {
  switch (section) {
    case "hero":
      return hero(ctx.ctl);
    case "capabilities":
      return capabilities();
    case "styles":
      return styles(ctx.skin);
    case "keyboard":
      return keyboard(ctx.ctl);
    case "layout":
      return ctx.sub === "json" ? layoutJson(ctx.layout) : layoutTsx(ctx.ctl);
    case "taskbar":
      return ctx.sub === "core" ? core(ctx.coreOutput) : taskbar();
    case "stack":
      return stack();
    case "install":
      return null;
  }
}

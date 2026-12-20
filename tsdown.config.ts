import { defineConfig } from "tsdown";

// Files that carry the directive: the three modules a Server Component reaches React code
// through. Everything else is left alone.
const clientModules = new Set([
  "react/manager/parts.js",
  "react/window/parts.js",
  "react/hooks.js",
]);

export default defineConfig({
  entry: { index: "src/index.ts", "core/index": "src/core/index.ts" },
  // One output file per source file, so the three client modules above exist as files of their
  // own that `dist/index.js` imports. When bundled, the bundler hoists the part namespaces into a
  // shared chunk and the entry never imports a file that could carry the directive.
  unbundle: true,
  format: "esm",
  dts: true,
  clean: true,
  platform: "neutral",
  deps: { neverBundle: ["react", "react-dom", "react/jsx-runtime"] },
  // `dist/index.js` has no directive. With it, `WindowManager` is one client reference whose
  // members (`WindowManager.Root`) a Server Component cannot read; re-exporting the namespace
  // from a client module gives each member its own client reference.
  banner: ({ fileName }) => (clientModules.has(fileName) ? '"use client";' : undefined),
});

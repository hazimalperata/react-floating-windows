import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts", "core/index": "src/core/index.ts" },
  format: "esm",
  dts: true,
  clean: true,
  platform: "neutral",
  deps: { neverBundle: ["react", "react-dom", "react/jsx-runtime"] },
  // Only the React entry is a client module. The core entry stays free of the directive so
  // it can be imported from server code.
  banner: ({ fileName }) => (fileName === "index.js" ? '"use client";' : undefined),
});

import { fileURLToPath } from "node:url";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { codeTheme } from "./src/code-theme.mjs";

const root = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  site: "https://hazimalperata.github.io",
  base: "/react-floating-windows",
  output: "static",
  trailingSlash: "always",
  build: { format: "directory" },
  integrations: [
    mdx(),
    react(),
    // /og/ and /banner/ are only the pages the pictures are drawn from.
    sitemap({
      filter: (page) => !/\/(og|banner)\/$/.test(new URL(page).pathname),
    }),
  ],
  // Fenced blocks are highlighted at build time; <Code> takes the same theme as a prop.
  markdown: { shikiConfig: { theme: codeTheme } },
  vite: {
    resolve: {
      // The site shows the library as it is in this checkout, so the package names point at its
      // source. The core entry must come first: the shorter name is a prefix of it.
      alias: [
        { find: /^react-floating-windows\/core$/, replacement: root("../src/core/index.ts") },
        { find: /^react-floating-windows$/, replacement: root("../src/index.ts") },
      ],
      // The library source lives outside this package, so it would find React in the root's
      // node_modules; deduplication keeps the page on one copy.
      dedupe: ["react", "react-dom"],
    },
    server: { fs: { allow: [root("..")] } },
  },
});

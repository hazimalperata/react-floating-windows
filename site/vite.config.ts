import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const page = (path: string) => resolve(import.meta.dirname, path);

// One HTML page per design direction, so each prototype is its own bundle and cannot break
// another. Relative base: the built site works from any path, as a project page will need.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: page("index.html"),
        d1: page("lab/1/index.html"),
        d2: page("lab/2/index.html"),
        d3: page("lab/3/index.html"),
        d4: page("lab/4/index.html"),
        d5: page("lab/5/index.html"),
      },
    },
  },
});

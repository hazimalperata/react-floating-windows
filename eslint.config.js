import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "coverage", ".superpowers", ".vitest", "tests/next", "site"] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // The two example test files are outside tsconfig.json on purpose (examples/tsconfig.json
        // checks them), so they get the default project, which has the same compiler options.
        projectService: {
          allowDefaultProject: ["tests/react/examples.test.tsx", "tests/ssr/examples.test.tsx"],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // The public types are written as `type` aliases on purpose: several are unions or
      // intersections, and one style across the package reads better than a mix.
      "@typescript-eslint/consistent-type-definitions": "off",
    },
  },
  {
    // The Rules of Hooks and the React Compiler rules apply wherever React code lives.
    files: [
      "src/react/**/*.{ts,tsx}",
      "src/index.ts",
      "tests/react/**/*.{ts,tsx}",
      "tests/ssr/**/*.{ts,tsx}",
      "dev/**/*.{ts,tsx}",
      "examples/**/*.{ts,tsx}",
    ],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // The core is framework-free: no React, no React DOM, no importing the React layer.
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["/react", "/react/**", "/react-dom", "/react-dom/**"],
              message: "src/core must stay free of React.",
            },
            {
              regex: "^\\.{1,2}/(.*/)?react(/|$)",
              message: "src/core must not import the React layer.",
            },
          ],
        },
      ],
    },
  },
  {
    // Plain JS files (this config, the build scripts) are outside the TypeScript project.
    files: ["**/*.js", "**/*.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
        fetch: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        AbortSignal: "readonly",
      },
    },
  },
);

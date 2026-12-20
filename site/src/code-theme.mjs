import { createCssVariablesTheme } from "shiki";

// One theme for the fenced blocks (astro.config.mjs) and for <Code> in the example cards, which
// does not read the Markdown setting. The --code-* variables are defined in styles/tokens.css.
export const codeTheme = createCssVariablesTheme({
  name: "toy-box",
  variablePrefix: "--code-",
  fontStyle: true,
});

/**
 * The three skins of the dress-up mat. These exact strings are injected as a stylesheet AND shown
 * in the code card, so what a visitor reads is what is running. They only use what the library
 * exposes: the `data-dragging` and `data-active` attributes of the frame.
 */
export type SkinId = "blocks" | "paper" | "night";

export const SKINS: Record<SkinId, { name: string; note: string; css: string }> = {
  blocks: {
    name: "Blocks",
    note: "This page's look",
    css: `[data-skin="blocks"] {
  --floor: #ffc83d;
}
[data-skin="blocks"] .window .body {
  background: #faf6ec;
  border: 3px solid #141414;
  border-radius: 20px;
  box-shadow: 6px 6px 0 #141414;
}
[data-skin="blocks"] .window[data-dragging] .body {
  box-shadow: 12px 12px 0 #141414;
}
[data-skin="blocks"] .window .titlebar {
  background: #2b59ff;
  color: #faf6ec;
  border-bottom: 3px solid #141414;
}
[data-skin="blocks"] .window .wbtn {
  background: #ffc83d;
  color: #141414;
  border: 3px solid #141414;
  border-radius: 50%;
}`,
  },
  paper: {
    name: "Paper",
    note: "Thin serif, hairlines",
    css: `[data-skin="paper"] {
  --floor: #e9e1cc;
}
[data-skin="paper"] .window .body {
  background: #fffdf7;
  color: #141414;
  border: 1px solid #141414;
  border-radius: 2px;
  box-shadow: 0 1px 0 #141414;
  font-family: "Fraunces Variable", serif;
  font-weight: 300;
}
[data-skin="paper"] .window[data-dragging] .body {
  box-shadow: 0 10px 0 -6px #14141433;
}
[data-skin="paper"] .window .titlebar {
  background: transparent;
  color: #141414;
  border-bottom: 1px solid #141414;
  font-weight: 300;
  letter-spacing: 0;
}
[data-skin="paper"] .window .wbtn {
  background: transparent;
  color: #141414;
  border: 1px solid #141414;
  border-radius: 0;
}`,
  },
  night: {
    name: "Night",
    note: "Dark, neon outline",
    css: `[data-skin="night"] {
  --floor: #0d0e18;
}
[data-skin="night"] .window .body {
  background: #0b0c14;
  color: #d9ffe9;
  border: 2px solid #5cffb0;
  border-radius: 10px;
  box-shadow: 0 0 16px #5cffb066;
}
[data-skin="night"] .window[data-dragging] .body {
  box-shadow: 0 0 28px #5cffb0aa;
}
[data-skin="night"] .window .titlebar {
  background: #0b0c14;
  color: #5cffb0;
  border-bottom: 2px solid #5cffb0;
  font-family: "JetBrains Mono Variable", monospace;
  font-weight: 700;
  letter-spacing: 0;
}
[data-skin="night"] .window .wbtn {
  background: transparent;
  color: #5cffb0;
  border: 2px solid #5cffb0;
  border-radius: 4px;
}`,
  },
};

export const SKIN_ORDER: SkinId[] = ["blocks", "paper", "night"];

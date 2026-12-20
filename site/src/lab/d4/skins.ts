/**
 * Three skins for the same window. The text of each is both what the editor shows and what is
 * injected into the page as a stylesheet, so the CSS on screen is the CSS that styles the
 * windows. Structure (flex layout, spacing) lives in the page's own stylesheet; a skin only
 * decides how the window looks in each state.
 */

export type SkinId = "paper" | "terminal" | "coral";

export const SKINS: { id: SkinId; file: string; css: string; focus: string }[] = [
  {
    id: "paper",
    file: "paper.css",
    focus: "active",
    css: `.window {
  background: #f4ecd8;
  color: #2b2416;
  border: 2px solid #2b2416;
  border-radius: 3px;
  box-shadow: 4px 4px 0 #2b2416;
}
.window[data-active] {
  background: #fffaf0;
}
.window[data-dragging] {
  box-shadow: 9px 9px 0 #2b2416;
  translate: -4px -4px;
}
.window[data-stage="maximized"] {
  box-shadow: none;
}
.titlebar {
  background: #e5d6aa;
  border-bottom: 2px solid #2b2416;
  font: 700 15px/1 Georgia, serif;
}
.btn {
  background: none;
  border: 0;
  color: inherit;
}`,
  },
  {
    id: "terminal",
    file: "terminal.css",
    focus: "active",
    css: `.window {
  background: #050505;
  color: #ffb454;
  border: 1px solid #7d5a2a;
  border-radius: 0;
  font: 13px/1.5 "Martian Mono Variable", monospace;
}
.window[data-active] {
  border-color: #ffb454;
  box-shadow: 0 0 0 1px #ffb454;
}
.window[data-dragging] {
  border-style: dashed;
}
.window[data-stage="snapped"] .titlebar {
  background: #b6f36a;
}
.titlebar {
  background: #ffb454;
  color: #050505;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.btn {
  background: none;
  border: 1px solid currentColor;
  border-radius: 0;
  color: inherit;
}`,
  },
  {
    id: "coral",
    file: "coral.css",
    focus: "dragging",
    css: `.window {
  background: #ffdccd;
  color: #3a1810;
  border-radius: 22px;
  box-shadow: 0 12px 28px rgb(0 0 0 / 0.4);
  transition: rotate 160ms, scale 160ms;
}
.window[data-active] {
  box-shadow: 0 18px 36px rgb(0 0 0 / 0.5);
}
.window[data-dragging] {
  rotate: -2deg;
  scale: 1.03;
}
.titlebar {
  background: #b8401c;
  border-radius: 22px 22px 0 0;
  color: #fff;
  font-weight: 700;
}
.btn {
  background: rgb(255 255 255 / 0.2);
  border: 0;
  border-radius: 999px;
  color: inherit;
}`,
  },
];

export const skinById = (id: SkinId) => SKINS.find((skin) => skin.id === id) ?? SKINS[0]!;

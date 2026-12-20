export type SkinName = "flat" | "outline" | "halftone";

export const SKIN_NAMES: { id: SkinName; label: string }[] = [
  { id: "flat", label: "Flat" },
  { id: "outline", label: "Outline" },
  { id: "halftone", label: "Halftone" },
];

/**
 * The CSS of each finish. The same strings are injected into a style element and shown beside
 * the window, so what the visitor reads is what the window wears.
 */
export const SKIN_CSS: Record<SkinName, string> = {
  flat: `.skin[data-skin="flat"] {
  background: #E8FF3A;
  border: 2px solid #0E0E0E;
}
.skin[data-skin="flat"][data-active] {
  box-shadow: 6px 6px 0 #0E0E0E;
}
.skin[data-skin="flat"][data-dragging] {
  opacity: 0.9;
}
.skin[data-skin="flat"] .skin__bar {
  background: #0E0E0E;
  color: #E8FF3A;
}`,
  outline: `.skin[data-skin="outline"] {
  background: transparent;
  border: 3px solid #0E0E0E;
}
.skin[data-skin="outline"][data-active] {
  outline: 3px dashed #0E0E0E;
  outline-offset: 5px;
}
.skin[data-skin="outline"][data-dragging] {
  background: #F6F3EA;
}
.skin[data-skin="outline"] .skin__bar {
  border-bottom: 3px solid #0E0E0E;
}`,
  halftone: `.skin[data-skin="halftone"] {
  background-color: #F6F3EA;
  background-image: radial-gradient(#0E0E0E 1.4px, transparent 1.7px);
  background-size: 9px 9px;
  background-position: calc(var(--window-x) * -1) calc(var(--window-y) * -1);
  border: 2px solid #0E0E0E;
}
.skin[data-skin="halftone"][data-active] {
  box-shadow: inset 0 0 0 4px #F6F3EA, inset 0 0 0 6px #0E0E0E;
}
.skin[data-skin="halftone"] .skin__bar {
  background: #0E0E0E;
  color: #F6F3EA;
}`,
};

export const SKIN_ALL_CSS = Object.values(SKIN_CSS).join("\n");

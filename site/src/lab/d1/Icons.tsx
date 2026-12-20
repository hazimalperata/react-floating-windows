import type { SectionId } from "./sections";

type Props = { size?: number };

function Svg({ size = 28, children }: Props & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 28 28"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** One pictogram per section, drawn on a 28 px grid with the page's 1.5 px stroke. */
export function DockIcon({ id, size }: { id: SectionId; size?: number }) {
  switch (id) {
    case "welcome":
      return (
        <Svg size={size}>
          <rect x="4" y="5" width="20" height="18" />
          <path d="M4 10h20" />
          <path d="M8 7.5h2M12 7.5h2" />
          <path d="M9 16l3 3 7-6" />
        </Svg>
      );
    case "features":
      return (
        <Svg size={size}>
          <rect x="4" y="4" width="12" height="9" />
          <rect x="12" y="11" width="12" height="9" fill="var(--surface)" />
          <path d="M8 24h12" />
        </Svg>
      );
    case "skins":
      return (
        <Svg size={size}>
          <rect x="4" y="4" width="12" height="12" />
          <rect x="8" y="8" width="12" height="12" fill="var(--surface)" />
          <rect x="12" y="12" width="12" height="12" fill="var(--surface)" />
        </Svg>
      );
    case "keyboard":
      return (
        <Svg size={size}>
          <rect x="3" y="8" width="22" height="13" />
          <path d="M7 12h2M12 12h2M17 12h2M21 12h1M7 17h14" />
        </Svg>
      );
    case "snap":
      return (
        <Svg size={size}>
          <rect x="4" y="5" width="20" height="18" />
          <path d="M14 5v18M14 14h10" />
        </Svg>
      );
    case "code":
      return (
        <Svg size={size}>
          <path d="M10 8l-6 6 6 6M18 8l6 6-6 6M16 5l-4 18" />
        </Svg>
      );
    case "stack":
      return (
        <Svg size={size}>
          <path d="M14 4l11 5-11 5-11-5z" />
          <path d="M3 14l11 5 11-5" />
          <path d="M3 19l11 5 11-5" />
        </Svg>
      );
    case "about":
      return (
        <Svg size={size}>
          <rect x="4" y="4" width="20" height="20" />
          <path d="M14 12v8" />
          <path d="M14 8v1" strokeWidth="2.5" />
        </Svg>
      );
  }
}

type ControlProps = { path: string };

/** Title bar control glyphs. Drawn, not typed, so the library's default labels apply. */
export function ControlIcon({ path }: ControlProps) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

export const CONTROL_PATHS = {
  minimize: "M2 9h8",
  maximize: "M2.5 2.5h7v7h-7z",
  close: "M2.5 2.5l7 7M9.5 2.5l-7 7",
};

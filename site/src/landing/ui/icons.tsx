/** Window buttons are plain shapes: circle, square, cross. Drawn here, hidden from assistive tech. */
type IconProps = { shape: "circle" | "square" | "cross" };

export function Glyph({ shape }: IconProps) {
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" focusable="false">
      {shape === "circle" ? (
        <circle cx="7" cy="7" r="3.2" fill="currentColor" />
      ) : shape === "square" ? (
        <rect x="3.4" y="3.4" width="7.2" height="7.2" fill="currentColor" />
      ) : (
        <path
          d="M3.4 3.4l7.2 7.2M10.6 3.4l-7.2 7.2"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function ArrowDownLeft() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false">
      <path
        d="M50 8C44 30 30 44 10 50M10 50l4-17M10 50l17 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Zigzag({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 120 24"
      width="120"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2 20L16 4l14 16 14-16 14 16 14-16 14 16 14-16"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CopyIcon({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
      {done ? (
        <path
          d="M4 10.5l4 4 8-9"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <rect
            x="7"
            y="7"
            width="9"
            height="9"
            rx="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          />
          <path
            d="M13 4.5V4a1 1 0 00-1-1H5a1 1 0 00-1 1v7a1 1 0 001 1h.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

import { forwardRef } from "react";
import { LICENSE, NAME } from "../facts";

export const SECTIONS = [
  { id: "a-01", label: "Sheet" },
  { id: "a-02", label: "Parts" },
  { id: "a-03", label: "Finish" },
  { id: "a-04", label: "Keys" },
  { id: "a-05", label: "Layout" },
  { id: "a-06", label: "Code" },
  { id: "a-07", label: "Spec" },
  { id: "a-08", label: "Notes" },
] as const;

/** The 1 px ink frame of the drawing sheet; the compile sequence draws it. */
export const Frame = forwardRef<SVGRectElement>(function Frame(_props, ref) {
  return (
    <svg className="sheet__frame" aria-hidden="true" focusable="false">
      <rect ref={ref} x="0.5" y="0.5" width="100%" height="100%" style={{ width: "calc(100% - 1px)", height: "calc(100% - 1px)" }} />
    </svg>
  );
});

export function Header({ current }: { current: number }) {
  return (
    <header className="hdr">
      <a className="hdr__brand mono" href="#a-01">
        <i aria-hidden="true" />
        {NAME}
      </a>
      <nav className="hdr__nav mono" aria-label="Sheets">
        {SECTIONS.map((section, index) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            aria-current={index + 1 === current ? "true" : undefined}
          >
            A-0{index + 1} {section.label}
          </a>
        ))}
      </nav>
      <div className="hdr__rule" aria-hidden="true" />
    </header>
  );
}

export function TitleBlock({ current }: { current: number }) {
  return (
    <aside className={current === 1 ? "tblock mono" : "tblock tblock--compact mono"} aria-label="Title block">
      <dl>
        <dt>Project</dt>
        <dd>{NAME}</dd>
        <dt>Sheet</dt>
        <dd>
          <span className="tblock__mark" aria-hidden="true" />
          {current} of {SECTIONS.length} · {SECTIONS[current - 1]?.label}
        </dd>
        <dt>Scale</dt>
        <dd>1:1</dd>
        <dt>License</dt>
        <dd>{LICENSE}</dd>
      </dl>
    </aside>
  );
}

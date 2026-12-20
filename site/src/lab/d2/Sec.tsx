import type { CSSProperties, ReactNode } from "react";

type Props = {
  n: number;
  title: string;
  lede?: ReactNode;
  children: ReactNode;
  wide?: boolean;
};

/** A drawing sheet section: numbered reference (ticks on scroll), a rule that draws itself, a title. */
export function Sec({ n, title, lede, children, wide }: Props) {
  return (
    <section id={`a-0${n}`} className="sec" data-sheet={n} aria-labelledby={`a-0${n}-t`}>
      <div className={wide ? "sec__inner sec__inner--wide" : "sec__inner"}>
        <header className="sec__head">
          <div className="sec__rule" aria-hidden="true" />
          <span className="sec__ref mono" style={{ "--target": n } as CSSProperties} aria-hidden="true" />
          <h2 className="sec__title" id={`a-0${n}-t`}>
            {title}
          </h2>
          {lede ? <p className="sec__lede">{lede}</p> : null}
        </header>
        {children}
      </div>
    </section>
  );
}

import { highlight } from "sugar-high";

type Props = {
  code: string;
  label?: string;
  className?: string;
};

/** Real, selectable code text, coloured by sugar-high. */
export function Code({ code, label, className = "" }: Props) {
  return (
    <pre className={`code ${className}`} tabIndex={0} aria-label={label}>
      <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
    </pre>
  );
}

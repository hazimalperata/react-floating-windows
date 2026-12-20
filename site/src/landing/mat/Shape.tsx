import { useEffect, useRef } from "react";
import { useMat } from "./MatContext";

type Props = {
  kind: "circle" | "square" | "half" | "ring";
  color: "red" | "blue" | "paper" | "ink";
  /** Position and size as percentages of the mat, so the shape scales with it. */
  left: string;
  top: string;
  size: string;
  rotate?: number;
};

/**
 * A large flat shape on a mat's floor. The outer element is nudged by the shape field (transform
 * only); the inner one carries the fixed rotation. It never takes pointer events.
 */
export function Shape({ kind, color, left, top, size, rotate = 0 }: Props) {
  const { field } = useMat();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (field === null || node === null) return;
    return field.add(node);
  }, [field]);
  return (
    <div
      ref={ref}
      className="shape"
      aria-hidden="true"
      style={{ left, top, width: size, aspectRatio: kind === "half" ? "2 / 1" : "1" }}
    >
      <div
        className={`shape__art shape__art--${kind}`}
        data-color={color}
        style={{ rotate: `${rotate}deg` }}
      />
    </div>
  );
}

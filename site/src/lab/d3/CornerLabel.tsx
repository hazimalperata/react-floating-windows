import { useEffect, useState } from "react";

const TOTAL = 8;

/** The fixed corner label: the number of the section in view, as `01/08`. */
export function CornerLabel() {
  const [index, setIndex] = useState(1);
  const [field, setField] = useState("acid");
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("section.sec[data-index]"));
    const pick = () => {
      const probe = window.innerHeight * 0.35;
      let best = sections[0];
      for (const section of sections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= probe) best = section;
      }
      if (best) {
        setIndex(Number(best.dataset.index));
        setField(best.dataset.field ?? "acid");
      }
    };
    pick();
    window.addEventListener("scroll", pick, { passive: true });
    window.addEventListener("resize", pick);
    return () => {
      window.removeEventListener("scroll", pick);
      window.removeEventListener("resize", pick);
    };
  }, []);
  return (
    <div className="corner" data-field={field} aria-hidden="true">
      {String(index).padStart(2, "0")}/{String(TOTAL).padStart(2, "0")}
    </div>
  );
}

import { useEffect, useState } from "react";
import { useWindowManager } from "react-floating-windows";

/** A chunky readout of the focused window's live x and y, from the store's rectangle listeners. */
export function Readout({ ids }: { ids: string[] }) {
  const store = useWindowManager();
  const [shown, setShown] = useState<{ id: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const read = () => {
      const snapshot = store.getSnapshot();
      const id =
        snapshot.activeId !== null && ids.includes(snapshot.activeId) ? snapshot.activeId : ids[0]!;
      const rect = store.getRect(id);
      if (rect === undefined) return;
      const x = Math.round(rect.x);
      const y = Math.round(rect.y);
      setShown((prev) =>
        prev && prev.id === id && prev.x === x && prev.y === y ? prev : { id, x, y },
      );
    };
    read();
    const off = ids.map((id) => store.subscribeRect(id, read));
    const offStore = store.subscribe(read);
    return () => {
      off.forEach((fn) => fn());
      offStore();
    };
  }, [store, ids]);

  return (
    <div className="readout" aria-hidden="true">
      <span className="readout__name">{shown?.id === "key-two" ? "Next one" : "Focus my bar"}</span>
      <span className="readout__num">
        x <b>{shown?.x ?? 0}</b>
      </span>
      <span className="readout__num">
        y <b>{shown?.y ?? 0}</b>
      </span>
    </div>
  );
}

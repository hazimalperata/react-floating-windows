import { useId } from "react";
import type { CycleKey, Ctl } from "./files";

type Field = keyof Ctl;

type Props = {
  show: readonly Field[];
  ctl: Ctl;
  /** `focus` is the line of the code the change belongs to. */
  onChange: (patch: Partial<Ctl>, focus: string) => void;
};

const FOCUS: Record<Field, string> = {
  zones: "snap",
  edges: "snap",
  grid: "snap",
  minW: "min",
  onTop: "top",
  cycleKey: "cycle",
};

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="ctl ctl-switch" onClick={() => onChange(!checked)}>
      <span className="ctl-label">{label}</span>
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
      <span className="ctl-value">{String(checked)}</span>
    </button>
  );
}

export function Controls({ show, ctl, onChange }: Props) {
  const id = useId();
  const has = (field: Field) => show.includes(field);
  return (
    <div className="controls" role="group" aria-label="Props">
      {has("zones") ? (
        <Switch label="snap.zones" checked={ctl.zones} onChange={(zones) => onChange({ zones }, FOCUS.zones)} />
      ) : null}
      {has("edges") ? (
        <Switch label="snap.edges" checked={ctl.edges} onChange={(edges) => onChange({ edges }, FOCUS.edges)} />
      ) : null}
      {has("onTop") ? (
        <Switch label="alwaysOnTop" checked={ctl.onTop} onChange={(onTop) => onChange({ onTop }, FOCUS.onTop)} />
      ) : null}
      {has("grid") ? (
        <label className="ctl ctl-range" htmlFor={`${id}-grid`}>
          <span className="ctl-label">snap.grid</span>
          <input
            id={`${id}-grid`}
            type="range"
            min={0}
            max={48}
            step={4}
            value={ctl.grid}
            onChange={(event) => onChange({ grid: Number(event.target.value) }, FOCUS.grid)}
          />
          <span className="ctl-value">{ctl.grid === 0 ? "null" : ctl.grid}</span>
        </label>
      ) : null}
      {has("minW") ? (
        <label className="ctl ctl-number" htmlFor={`${id}-min`}>
          <span className="ctl-label">minSize.width</span>
          <input
            id={`${id}-min`}
            type="number"
            min={100}
            max={280}
            step={10}
            value={ctl.minW}
            onChange={(event) => {
              const value = Math.min(280, Math.max(100, Number(event.target.value) || 100));
              onChange({ minW: value }, FOCUS.minW);
            }}
          />
        </label>
      ) : null}
      {has("cycleKey") ? (
        <label className="ctl ctl-select" htmlFor={`${id}-cycle`}>
          <span className="ctl-label">cycleKey</span>
          <select
            id={`${id}-cycle`}
            value={ctl.cycleKey}
            onChange={(event) => onChange({ cycleKey: event.target.value as CycleKey }, FOCUS.cycleKey)}
          >
            <option value="F6">F6</option>
            <option value="F7">F7</option>
            <option value="F8">F8</option>
            <option value="off">false</option>
          </select>
        </label>
      ) : null}
    </div>
  );
}

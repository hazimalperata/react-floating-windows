import { useWindowManager, useWindows } from "react-floating-windows";
import { DockIcon } from "./Icons";
import { openFromDock, showOnPhone } from "./fx";
import { SECTIONS } from "./sections";

/**
 * The taskbar: one button per section, built from `useWindows()`. A pressed button is an open
 * window, a dot marks the active one. Clicking opens, focuses or minimizes.
 */
export function Dock({ phone }: { phone: boolean }) {
  const store = useWindowManager();
  const windows = useWindows();
  const byId = new Map(windows.map((info) => [info.id, info]));

  return (
    <nav className="dock" aria-label="Windows">
      {SECTIONS.map((item, index) => {
        const info = byId.get(item.id);
        const visible = info?.isOpen === true && info.stage !== "minimized";
        return (
          <button
            key={item.id}
            type="button"
            className="dock-item"
            data-dock={item.id}
            data-active={info?.isActive ? "" : undefined}
            aria-pressed={visible}
            style={{ ["--i" as string]: index }}
            onClick={() => (phone ? showOnPhone(store, item.id) : openFromDock(store, item.id))}
          >
            <span className="dock-icon">
              <DockIcon id={item.id} size={phone ? 24 : 28} />
            </span>
            <span className="dock-label">
              <span className="label-full">{item.label}</span>
              <span className="label-short">{item.short}</span>
            </span>
            <span className="dock-dot" aria-hidden="true" />
          </button>
        );
      })}
    </nav>
  );
}

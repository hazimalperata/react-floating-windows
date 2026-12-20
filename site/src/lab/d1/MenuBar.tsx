import { useEffect, useState } from "react";
import { NAME } from "../facts";
import { CopyInstall } from "./CopyInstall";

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const day = now.toLocaleDateString([], { weekday: "short" });
  return (
    <time className="clock" dateTime={now.toISOString()}>
      <span className="clock-day">{day}</span> {time}
    </time>
  );
}

/** The slim bar on top: the name, the boot meter, the install command and the real time. */
export function MenuBar({ phone }: { phone: boolean }) {
  return (
    <header className="menubar">
      <div className="menubar-name">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <rect x="1.75" y="2.75" width="9.5" height="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="4.75" y="5.75" width="9.5" height="8.5" fill="var(--sun)" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span>{NAME}</span>
      </div>
      <div className="meter" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <i key={index} style={{ ["--i" as string]: index }} />
        ))}
      </div>
      <div className="menubar-spacer" />
      {phone ? null : <CopyInstall variant="bar" />}
      <Clock />
    </header>
  );
}

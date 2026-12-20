import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { NAME } from "./facts";

const DIRECTIONS = [
  { n: 1, name: "Desktop", says: "The page is the desktop: every section is a window you can move." },
  { n: 2, name: "Blueprint", says: "A drawing sheet that measures real windows as you drag them." },
  { n: 3, name: "Kinetic Poster", says: "Flat colour and giant type; windows are the moving panels." },
  { n: 4, name: "Night Editor", says: "Code on the left, the windows it makes on the right." },
  { n: 5, name: "Toy Box", says: "Windows as objects to throw, stack and snap." },
] as const;

/** The lab's index: a plain list, so the five pages are one click apart. Not a design. */
function Index() {
  return (
    <main style={{ font: "16px/1.5 system-ui, sans-serif", maxWidth: 640, margin: "64px auto", padding: 16 }}>
      <h1 style={{ fontSize: 22 }}>{NAME}: design lab</h1>
      <p>Five directions for the site. Each is a working page; open one, scroll it and drag its windows.</p>
      <ol style={{ paddingLeft: 20 }}>
        {DIRECTIONS.map((d) => (
          <li key={d.n} style={{ margin: "12px 0" }}>
            <a href={`./lab/${d.n}/`}>{d.name}</a>
            <br />
            <span style={{ color: "#555" }}>{d.says}</span>
          </li>
        ))}
      </ol>
      <p style={{ color: "#555" }}>
        Add <code>?motion=off</code> to a page's address to see it with motion reduced.
      </p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Index />
  </StrictMode>,
);

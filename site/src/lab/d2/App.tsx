import "@fontsource-variable/inter-tight";
import "@fontsource-variable/jetbrains-mono";
import "./styles/base.css";
import "./styles/plate.css";
import "./styles/hero.css";
import "./styles/sections.css";
import { useEffect, useRef, useState } from "react";
import { Frame, Header, SECTIONS, TitleBlock } from "./Chrome";
import { Hero } from "./Hero";
import { What } from "./sections/What";
import { Style } from "./sections/Style";
import { Keys } from "./sections/Keys";
import { Layout } from "./sections/Layout";
import { Close, CodeSection, Stack } from "./sections/Tail";

/** Direction 2: Blueprint. An engineering drawing that measures real windows. */
export function App() {
  const frame = useRef<SVGRectElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    document.title = "react-floating-windows · Blueprint";
  }, []);

  // The sheet number in the header and the title block follows the section under the middle of the viewport.
  useEffect(() => {
    const nodes = SECTIONS.map((section) => document.getElementById(section.id)).filter(
      (node): node is HTMLElement => node !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(SECTIONS.findIndex((s) => s.id === entry.target.id) + 1);
        }
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="sheet">
      <div className="sheet__grid" ref={grid} aria-hidden="true" />
      <Frame ref={frame} />
      <Header current={current} />
      <TitleBlock current={current} />
      <main>
        <Hero frame={frame} grid={grid} />
        <What />
        <Style />
        <Keys />
        <Layout />
        <CodeSection />
        <Stack />
        <Close />
      </main>
      <footer className="foot">
        <p>
          Sheet numbers, section rules and the progress line under the header run on the browser&apos;s
          scroll timeline (animation-timeline) where it is supported.
        </p>
      </footer>
    </div>
  );
}

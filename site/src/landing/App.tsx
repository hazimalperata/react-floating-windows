import "@fontsource-variable/unbounded/wght.css";
import "@fontsource-variable/familjen-grotesk/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource-variable/fraunces/wght.css";
import "../styles/tokens.css";
import "./styles/base.css";
import "./styles/mat.css";
import "./styles/window.css";
import "./styles/sections.css";
import "./styles/scroll.css";
import { LINKS, NAME } from "./facts";
import { DOCS_HREF, EXAMPLES_HREF } from "./links";
import { Capabilities } from "./sections/Capabilities";
import { Close } from "./sections/Close";
import { CodeSection } from "./sections/CodeSection";
import { Dress } from "./sections/Dress";
import { Hero } from "./sections/Hero";
import { Keyboard } from "./sections/Keyboard";
import { LayoutSection } from "./sections/LayoutSection";
import { Stack } from "./sections/Stack";
import { SearchButton } from "./ui/SearchButton";

/** Direction 5: Toy Box. Windows are objects: throw them, stack them, drop them into targets. */
export function App() {
  return (
    <div className="page">
      <nav className="topbar" aria-label="Project">
        <span className="topbar__name">
          <span className="topbar__dot" aria-hidden="true" />
          {NAME}
        </span>
        <span className="topbar__links">
          <a href={DOCS_HREF}>Docs</a>
          <a href={EXAMPLES_HREF}>Examples</a>
          <a href={LINKS.github} target="_blank" rel="noreferrer">
            GitHub<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a href={LINKS.npm} target="_blank" rel="noreferrer">
            npm<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <SearchButton />
        </span>
      </nav>
      <main>
        <Hero />
        <Capabilities />
        <Dress />
        <Keyboard />
        <LayoutSection />
        <CodeSection />
        <Stack />
        <Close />
      </main>
    </div>
  );
}

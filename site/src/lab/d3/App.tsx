import { useEffect } from "react";
import { NAME } from "../facts";
import "./fonts";
import "./css/base.css";
import "./css/window.css";
import "./css/hero.css";
import "./css/sections.css";
import "./css/marquee.css";
import { Close } from "./Close";
import { CodeSection } from "./CodeSection";
import { CornerLabel } from "./CornerLabel";
import { Hero } from "./Hero";
import { Keyboard } from "./Keyboard";
import { Marquee } from "./Marquee";
import { SnapLayout } from "./SnapLayout";
import { Stack } from "./Stack";
import { StyleIt } from "./StyleIt";
import { WhatItDoes } from "./WhatItDoes";

/** Direction 3: Kinetic Poster. Flat colour fields, enormous variable type, live windows. */
export function App() {
  useEffect(() => {
    document.title = `${NAME}: windows for React, styled by you`;
  }, []);
  return (
    <>
      <CornerLabel />
      <main>
        <Hero />
        <Marquee />
        <WhatItDoes />
        <StyleIt />
        <Keyboard />
        <SnapLayout />
        <CodeSection />
        <Stack />
        <Close />
      </main>
    </>
  );
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { syncMotionAttribute } from "../useMotionEnabled";
import { App } from "./App";

syncMotionAttribute();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

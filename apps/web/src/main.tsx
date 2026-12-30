import "@fontsource-variable/onest";
import "@fontsource-variable/oxanium";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/hive.css";
import "./styles/shell.css";
import "./styles/schedule.css";
import "./styles/screens.css";
import "./styles/print.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

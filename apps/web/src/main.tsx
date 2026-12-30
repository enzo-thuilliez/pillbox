import "@fontsource-variable/doto";
import "@fontsource-variable/onest";
import "@fontsource-variable/unbounded";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/brand.css";
import "./styles/toast.css";
import "./styles/waiting.css";
import "./styles/shell.css";
import "./styles/schedule.css";
import "./styles/screens.css";
import "./styles/forms.css";
import "./styles/team.css";
import "./styles/rules.css";
import "./styles/copilot.css";
import "./styles/week.css";
import "./styles/print.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("the demo warns visitors and has no copilot", () => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  render(<App />);
  expect(screen.queryByRole("note")).toBeNull();
  expect(screen.getByRole("region", { name: "Copilote" })).toBeDefined();
  cleanup();

  vi.stubEnv("VITE_DEMO", "true");
  render(<App />);
  expect(screen.getByRole("note").textContent).toMatch(/aucun vrai nom/);
  expect(screen.queryByRole("region", { name: "Copilote" })).toBeNull();
});

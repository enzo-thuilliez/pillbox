import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SafetyNet } from "./SafetyNet";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let broken = false;

function Fragile() {
  if (broken) throw new Error("bug");
  return <p>Le planning</p>;
}

test("a screen that breaks can be opened again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  broken = true;
  render(
    <SafetyNet>
      <Fragile />
    </SafetyNet>,
  );
  expect(screen.getByRole("alert").textContent).toMatch(/Cet écran s'est arrêté/);
  broken = false;
  fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
  await screen.findByText("Le planning");
});

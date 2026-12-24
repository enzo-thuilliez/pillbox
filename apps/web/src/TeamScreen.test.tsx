import type { Employee } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TeamScreen } from "./TeamScreen";

const sam: Employee = {
  id: "E1",
  name: "Sam",
  role: "technician",
  hours_a: 35,
  hours_b: 31.5,
  active: true,
  notes: "",
};
const server = vi.fn<typeof fetch>();

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  server.mockImplementation(async (url, init) => {
    if (init?.method === "GET") return Response.json([sam]);
    const id = init?.method === "PUT" ? String(url).split("/").at(-1) : "E2";
    return Response.json({ id, ...JSON.parse(String(init?.body)) });
  });
  vi.stubGlobal("fetch", server);
});

afterEach(() => {
  cleanup();
  server.mockReset();
});

const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

test("adds someone to the team", async () => {
  render(<TeamScreen />);
  await screen.findByText("31,5 h");
  fireEvent.click(screen.getByRole("button", { name: "Ajouter une personne" }));
  fill("Nom", " Lou ");
  fill("Métier", "pharmacist");
  fill("Heures, semaine B", "28");
  save();

  await screen.findByRole("button", { name: "Modifier Lou" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(JSON.parse(String(server.mock.lastCall?.[1]?.body))).toEqual({
    name: "Lou",
    role: "pharmacist",
    hours_a: 35,
    hours_b: 28,
    active: true,
    notes: "",
  });
});

test("someone who leaves moves to the second list", async () => {
  render(<TeamScreen />);
  fireEvent.click(await screen.findByRole("button", { name: "Modifier Sam" }));
  fireEvent.click(screen.getByLabelText("Fait partie de l'équipe"));
  save();
  const heading = await screen.findByText("Ne font plus partie de l'équipe");
  expect(within(heading.closest("section") as HTMLElement).getByText("Sam")).toBeDefined();
  expect(server.mock.lastCall?.[0]).toBe("/api/employees/E1");
});

test("hours off the half-hour grid are refused without calling the API", async () => {
  render(<TeamScreen />);
  fireEvent.click(await screen.findByRole("button", { name: "Modifier Sam" }));
  fill("Heures, semaine A", "34.2");
  // Skips the browser's own check, as an old browser would.
  fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement);
  expect((await screen.findByRole("alert")).textContent).toMatch(/par demi-heure/);
  expect(server).toHaveBeenCalledTimes(1);
});

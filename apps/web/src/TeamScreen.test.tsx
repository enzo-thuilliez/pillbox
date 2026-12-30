import type { Employee, Schedule } from "@pillbox/schema";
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
const schedule: Schedule = {
  A: {
    E1: { monday: [{ start: "09:30", end: "16:00" }], friday: [{ start: "14:00", end: "18:00" }] },
  },
  B: {},
};
let team: Employee[];
const server = vi.fn<typeof fetch>();

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  team = [sam];
  server.mockImplementation(async (url, init) => {
    if (url === "/api/schedule") return Response.json(schedule);
    if (init?.method === "GET") return Response.json(team);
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
  fireEvent.click(screen.getByRole("radio", { name: "Pharmacien·ne" }));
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
  expect(server.mock.calls.every(([, init]) => init?.method === "GET")).toBe(true);
});

test("a card shows the days of each week, and still shows without them", async () => {
  const view = render(<TeamScreen />);
  await screen.findByRole("img", { name: "Travaille lundi et vendredi" });
  screen.getByRole("img", { name: "Aucun horaire" });
  view.unmount();

  server.mockImplementation(async (url) =>
    url === "/api/schedule" ? new Response(null, { status: 500 }) : Response.json(team),
  );
  render(<TeamScreen />);
  await screen.findByText(/jours travaillés ne s'affichent pas/);
  expect(screen.getByRole("button", { name: "Modifier Sam" })).toBeDefined();
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the summary counts each role and filters the cards", async () => {
  team = [sam, { ...sam, id: "E2", name: "Lou", role: "pharmacist", hours_a: 28 }];
  render(<TeamScreen />);
  await screen.findByRole("radio", { name: /^2 ?Toute l'équipe ?A : 63 h B : 63 h$/ });
  fireEvent.click(screen.getByRole("radio", { name: /^1 ?Pharmacien/ }));
  expect(screen.getByRole("button", { name: "Modifier Lou" })).toBeDefined();
  expect(screen.queryByRole("button", { name: "Modifier Sam" })).toBeNull();
});

test("an empty team says how to start", async () => {
  team = [];
  render(<TeamScreen />);
  const start = await screen.findByRole("button", { name: "Commencer l'équipe" });
  start.focus();
  fireEvent.click(start);
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(document.activeElement).toBe(start);
});

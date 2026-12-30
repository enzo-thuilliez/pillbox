import type { Employee, Schedule } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ReferenceScreen } from "./ReferenceScreen";

const employee: Employee = {
  id: "E1",
  name: "Sam",
  role: "technician",
  hours_a: 8,
  hours_b: 4,
  active: true,
  notes: "",
};
const employees = [employee, { ...employee, id: "E2", name: "Lou", active: false }];
const schedule: Schedule = {
  A: { E1: { monday: [{ start: "08:30", end: "12:30" }] } },
  B: { E1: { tuesday: [{ start: "14:00", end: "18:00" }] } },
};

const server = vi.fn<typeof fetch>();

beforeEach(() => {
  // jsdom has no showModal.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  server.mockImplementation(async (url, init) => {
    if (init?.method === "PUT") return new Response(init.body as string);
    return Response.json(String(url).endsWith("/employees") ? employees : schedule);
  });
  vi.stubGlobal("fetch", server);
});

afterEach(() => {
  cleanup();
  server.mockReset();
});

test("shows active employees and switches between weeks A and B", async () => {
  render(<ReferenceScreen />);
  await screen.findByRole("button", { name: "Modifier Sam, lundi : 8h30 – 12h30" });
  expect(screen.queryByText("Lou")).toBeNull();
  expect(screen.getByText("contrat : 8 h")).toBeDefined(); // 4 h planned

  fireEvent.click(screen.getByRole("radio", { name: "Semaine B" }));
  screen.getByRole("button", { name: "Modifier Sam, mardi : 14h – 18h" });
  screen.getByRole("button", { name: "Modifier Sam, lundi : repos" });
  expect(screen.queryByText(/^contrat/)).toBeNull();
});

test("adds a shift, saves it and updates the total", async () => {
  render(<ReferenceScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /^Modifier Sam, lundi/ }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Ajouter une vacation" }));
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));

  await screen.findByRole("button", { name: "Modifier Sam, lundi : 8h30 – 12h30, 14h – 18h" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("8 h")).toBeDefined();
  expect(server).toHaveBeenLastCalledWith(
    "/api/schedule/A/E1/monday",
    expect.objectContaining({
      method: "PUT",
      body: '[{"start":"08:30","end":"12:30"},{"start":"14:00","end":"18:00"}]',
    }),
  );
});

test("refuses a shift that ends before it starts, without calling the API", async () => {
  render(<ReferenceScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /^Modifier Sam, lundi/ }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Fin"), { target: { value: "08:00" } });
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  expect((await dialog.findByRole("alert")).textContent).toMatch(/finir après son début/);
  expect(server).toHaveBeenCalledTimes(2);
});

test("the day editor copies another day, empties the day and counts the week", async () => {
  render(<ReferenceScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /^Modifier Sam, mardi/ }));
  const dialog = within(screen.getByRole("dialog"));
  const total = () => dialog.getByText(/^Journée/).parentElement?.textContent;
  expect(total()).toBe("Journée reposSemaine A 4 h sur 8 h");
  fireEvent.click(dialog.getByRole("button", { name: "Comme lundi : 8h30 – 12h30" }));
  expect(total()).toBe("Journée 4 hSemaine A 8 h sur 8 h");
  fireEvent.click(dialog.getByRole("button", { name: "Jour de repos" }));
  expect(dialog.getAllByRole("button", { name: "Ajouter une vacation" })).toHaveLength(2);
  expect(total()).toBe("Journée reposSemaine A 4 h sur 8 h");
});

test("an afternoon alone stays in the afternoon, and a long morning pushes it later", async () => {
  render(<ReferenceScreen />);
  await screen.findByRole("button", { name: /^Modifier Sam, lundi/ });
  fireEvent.click(screen.getByRole("radio", { name: "Semaine B" }));
  fireEvent.click(screen.getByRole("button", { name: /^Modifier Sam, mardi/ }));
  const morning = within(screen.getByRole("group", { name: "Matin" }));
  const afternoon = within(screen.getByRole("group", { name: "Après-midi" }));
  const value = (label: string) => (afternoon.getByLabelText(label) as HTMLSelectElement).value;
  expect(value("Début")).toBe("14:00");

  fireEvent.click(afternoon.getByRole("button", { name: "Retirer" }));
  fireEvent.click(morning.getByRole("button", { name: "Ajouter une vacation" }));
  fireEvent.change(morning.getByLabelText("Fin"), { target: { value: "16:30" } });
  fireEvent.click(afternoon.getByRole("button", { name: "Ajouter une vacation" }));
  expect([value("Début"), value("Fin")]).toEqual(["17:30", "19:30"]);
});

test("keeps the editor open when saving fails", async () => {
  render(<ReferenceScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /^Modifier Sam, lundi/ }));
  server.mockResolvedValueOnce(new Response(null, { status: 500 }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  expect((await dialog.findByRole("alert")).textContent).toMatch(/pas enregistré/);
});

test("says so when the schedule cannot be loaded", async () => {
  server.mockResolvedValue(new Response(null, { status: 500 }));
  render(<ReferenceScreen />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/Impossible d'afficher/);
});

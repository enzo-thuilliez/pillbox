import type { Absence, Employee, Option, Peak, Rule, Swap, WeekPlan } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { addDays, currentMonday } from "./dates";

const monday = currentMonday();
const morning = [{ start: "08:30", end: "12:30" }];
const evening = [{ start: "15:00", end: "19:00" }];

const person = (id: string, name: string): Employee => ({
  id,
  name,
  role: "technician",
  hours_a: 4,
  hours_b: 4,
  active: true,
  notes: "",
});
const option = (objective: Option["objective"], schedule: Option["schedule"]): Option => ({
  objective,
  status: schedule ? "optimal" : "infeasible",
  schedule,
  unmet_preferences: [],
  changed_slots: 0,
});

let plan: WeekPlan;
let absences: Absence[];
let peaks: Peak[];
let swaps: Swap[];
/** Answers per "METHOD /path"; a number is an error status with its code. */
let routes: Record<string, (body: string) => unknown>;
const calls: string[] = [];

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  location.hash = "";
  calls.length = 0;
  absences = [];
  peaks = [];
  swaps = [];
  plan = {
    monday,
    week: "A",
    schedule: { E1: { monday: morning }, E2: { tuesday: morning } },
    closed_days: [],
    absent_days: {},
    absent_hours: {},
    extra_hours: {},
    applied: false,
  };
  const week = `/api/weeks/${monday}`;
  routes = {
    "GET /api/employees": () => [person("E1", "Sam"), person("E2", "Lou")],
    "GET /api/absences": () => absences,
    "GET /api/peaks": () => peaks,
    "GET /api/swaps": () => swaps,
    "GET /api/rules": () => [],
    "POST /api/swaps": (body) => {
      swaps = [{ id: "S1", ...JSON.parse(body) }];
      return swaps[0];
    },
    "POST /api/peaks": (body) => {
      peaks = [{ id: "P1", ...JSON.parse(body) }];
      return peaks[0];
    },
    "DELETE /api/peaks/P1": () => {
      peaks = [];
      return new Response(null, { status: 204 });
    },
    [`GET ${week}`]: () => plan,
    "POST /api/absences": (body) => {
      absences = [{ id: "A1", ...JSON.parse(body) }];
      plan = { ...plan, absent_days: { E1: ["monday"] } };
      return absences[0];
    },
    [`POST ${week}/options/fewest_changes`]: () =>
      option("fewest_changes", { E1: {}, E2: { tuesday: evening } }),
    [`POST ${week}/options/shared_changes`]: () => option("shared_changes", null),
    [`POST ${week}/options/even_days`]: () => new Response(null, { status: 503 }),
    [`POST ${week}/options/fewest_changes/apply`]: () => {
      plan = { ...plan, schedule: { E1: {}, E2: { tuesday: evening } }, applied: true };
      return plan;
    },
    [`POST ${week}/undo`]: () => {
      plan = { ...plan, schedule: { E1: {}, E2: { tuesday: morning } }, applied: false };
      return plan;
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (url, init) => {
      const key = `${init?.method} ${url}`;
      calls.push(key);
      const answer = routes[key]?.(String(init?.body));
      return answer instanceof Response ? answer : Response.json(answer);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const click = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }));

/** A capsule, whose two halves hold the start and the end. */
const shift = (hours: string) =>
  screen.findByText(
    (_, element) => element?.className === "shift" && element.textContent === hours,
  );

test("from an absence to an applied schedule, and back", async () => {
  render(<App />);
  await screen.findByText("Personne n'est absent cette semaine.");
  await click("Ajouter une absence");
  await click("Enregistrer");
  await screen.findByText(/^Sam : congés/);
  expect(screen.getByText("Absent·e")).toBeDefined();
  // The hours planned on the day away no longer count.
  expect(screen.getByRole("row", { name: /^Sam/ }).lastElementChild?.textContent).toBe("0 h");

  await click("Proposer des plannings");
  const card = await screen.findByText("1 journée modifiée pour 1 personne.");
  expect(card).toBeDefined();
  expect(screen.getByText(/^Aucun planning possible/)).toBeDefined();
  expect(await screen.findByText(/ne répond pas/)).toBeDefined();
  // The table shows the option, and what it replaces.
  expect(await shift("15h – 19h")).toBeDefined();
  expect(screen.getByText("avant : 8h30 – 12h30")).toBeDefined();

  await click("Appliquer");
  await screen.findByText(/planning modifié pour cette semaine/);
  expect(screen.queryByText(/^avant/)).toBeNull();
  expect(screen.queryByRole("region", { name: "Propositions" })).toBeNull();

  await click("Annuler la dernière modification");
  await shift("8h30 – 12h30");
  // Some options had a schedule: there was nothing to explain.
  expect(calls.some((call) => call.endsWith("/explain"))).toBe(false);
});

test("each option lists the preferences it breaks, the most important first", async () => {
  const dayOff: Rule = {
    id: "R1",
    employee_id: "E2",
    type: "day_off",
    priority: "low",
    days: ["tuesday"],
    week: null,
    active: true,
  };
  const late: Rule = { ...dayOff, id: "R2", type: "not_after", time: "18:00", priority: "high" };
  routes["GET /api/rules"] = () => [dayOff, late];
  const unmet = { days: ["tuesday" as const], amount: 1 };
  routes[`POST /api/weeks/${monday}/options/fewest_changes`] = () => ({
    ...option("fewest_changes", { E1: {}, E2: { tuesday: evening } }),
    unmet_preferences: [
      { ...unmet, rule_id: "R1", reason: "higher_priority_rule", overridden_by: "R2" },
      { ...unmet, rule_id: "R2", reason: "contract_hours", overridden_by: null },
    ],
  });
  render(<App />);
  await click("Proposer des plannings");
  await screen.findByText(/2 préférences non respectées/);
  const list = await screen.findByRole("list", { name: "Préférences non respectées" });
  expect(
    within(list)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent),
  ).toEqual([
    "Lou, mardi : «\u00a0Ne travaille pas après 18h, mardi\u00a0»Très importantSans doute pour atteindre les heures du contrat.",
    "Lou, mardi : «\u00a0Ne travaille pas, mardi\u00a0»Si possibleSans doute à cause d'une règle plus importante : «\u00a0Ne travaille pas après 18h, mardi\u00a0».",
  ]);
});

test("an absence confirmed in the chat gets its options at once", async () => {
  const data = { employee_id: "E1", type: "sick", start_date: monday, end_date: monday };
  routes["POST /api/copilot"] = () => ({ event: { type: "absence", data } });
  render(<App />);
  await screen.findByText("Personne n'est absent cette semaine.");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Sam est malade lundi" } });
  await click("Envoyer");
  // Browsers may return a promise here, which React would take for a clean-up function.
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as never;
  await click("Confirmer l'absence");
  await screen.findByText("1 journée modifiée pour 1 personne.");
  expect(calls.filter((call) => call.includes("/options/"))).toHaveLength(3);
});

test("an option that no longer fits the absences says so", async () => {
  routes[`POST /api/weeks/${monday}/options/fewest_changes/apply`] = () =>
    Response.json({ error: "option_outdated" }, { status: 409 });
  render(<App />);
  await click("Proposer des plannings");
  await screen.findByText(/ne répond pas/);
  await click("Appliquer");
  expect((await screen.findByRole("alert")).textContent).toMatch(/Relancez le calcul/);
});

test("a day is closed, then opened again", async () => {
  const sent: string[] = [];
  routes[`PUT /api/weeks/${monday}/days/monday`] = (body) => {
    sent.push(body);
    plan = { ...plan, closed_days: JSON.parse(body).closed ? ["monday"] : [] };
    return new Response(null, { status: 204 });
  };
  render(<App />);
  await click("Fermer un jour");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Enregistrer" }));
  expect(await screen.findAllByRole("cell", { name: "Fermé" })).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: /^Ouvrir le lun/ }));
  await waitFor(() => expect(screen.queryByRole("cell", { name: "Fermé" })).toBeNull());
  expect(sent).toEqual(['{"closed":true}', '{"closed":false}']);
});

test("printing shows the schedule in force, not an option", async () => {
  const printed = vi.fn(() => screen.queryByText(/^avant :/) === null);
  vi.stubGlobal("print", printed);
  render(<App />);
  await click("Proposer des plannings");
  await screen.findAllByText(/^avant :/);
  await click("Imprimer");
  expect(printed).toHaveReturnedWith(true);
});

test("a peak is added to the week, then deleted", async () => {
  render(<App />);
  await click("Ajouter un renfort");
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("À"), { target: { value: "15:00" } });
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  await dialog.findByRole("alert"); // it would end before it starts
  expect(peaks).toEqual([]);

  fireEvent.change(dialog.getByLabelText("À"), { target: { value: "18:30" } });
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  await screen.findByText(/de 16h à 18h30, 4 personnes présentes/);
  expect(peaks).toEqual([{ id: "P1", date: monday, start: "16:00", end: "18:30", staff: 4 }]);

  fireEvent.click(screen.getByRole("button", { name: /^Supprimer le renfort/ }));
  await waitFor(() => expect(screen.queryByText(/^le .* présentes$/)).toBeNull());
});

test("a swap needs two people and two days", async () => {
  render(<App />);
  await click("Ajouter un échange");
  const dialog = within(screen.getByRole("dialog"));
  const save = () => fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  const other = dialog.getByRole("combobox", { name: "Avec qui ?" });
  fireEvent.change(other, { target: { value: "E1" } });
  save();
  await dialog.findByText("Choisissez deux personnes différentes.");

  fireEvent.change(other, { target: { value: "E2" } });
  save();
  await screen.findByText(/^Sam cède le .*, Lou cède le/);
  const [date, other_date] = [monday, addDays(monday, 1)];
  expect(swaps).toEqual([
    { id: "S1", employee_id: "E1", date, other_employee_id: "E2", other_date },
  ]);
});

test("a week without any schedule says what blocks it", async () => {
  const week = `/api/weeks/${monday}`;
  routes[`POST ${week}/options/fewest_changes`] = () => option("fewest_changes", null);
  routes["GET /api/rules"] = () => [];
  routes[`POST ${week}/explain`] = () => ({
    status: "optimal",
    rules: [],
    hours: [{ employee_id: "E2", extra_hours: 4 }],
    staff: [],
  });
  render(<App />);
  await click("Proposer des plannings");
  await screen.findByText("Faire travailler Lou 4 h de plus que prévu");

  // Accepting the hours computes again at once.
  routes[`POST ${week}/extra-hours`] = (body) => {
    expect(JSON.parse(body)).toEqual([{ employee_id: "E2", extra_hours: 4 }]);
    plan = { ...plan, extra_hours: { E2: 4 } };
    return plan;
  };
  routes[`POST ${week}/options/fewest_changes`] = () =>
    option("fewest_changes", { E1: {}, E2: { tuesday: evening } });
  await click("Accepter ces heures pour cette semaine");
  await screen.findByText(/journées? modifiées? pour/);
  expect(screen.getByText(/^Lou : 4 h de plus/)).toBeDefined();
  expect(screen.queryByRole("region", { name: "Ce qui bloque" })).toBeNull();
});

test("the first visit asks whether the week is A or B", async () => {
  let cycle = "";
  routes[`GET /api/weeks/${monday}`] = () =>
    cycle ? plan : Response.json({ error: "cycle_not_set" }, { status: 409 });
  routes["PUT /api/cycle"] = (body) => {
    cycle = JSON.parse(body).week_a_monday;
    return { week_a_monday: cycle };
  };
  render(<App />);
  await click("Semaine B");
  await screen.findByText("Semaine A"); // what the stub answers once the cycle is set
  expect((Date.parse(cycle) - Date.parse(monday)) / 86_400_000).toBe(7);
});

test("the navigation leads to the reference schedule", async () => {
  routes["GET /api/schedule"] = () => ({ A: plan.schedule, B: {} });
  render(<App />);
  const link = within(screen.getByRole("navigation")).getByRole("link", {
    name: "Planning de référence",
  });
  expect(link.getAttribute("href")).toBe("#reference");
  location.hash = "#reference";
  fireEvent(window, new HashChangeEvent("hashchange"));
  await screen.findByRole("button", { name: "Modifier Sam, lundi : 8h30 – 12h30" });
});

test("an absence of a few hours keeps the rest of the day", async () => {
  routes["POST /api/absences"] = (body) => {
    absences = [{ id: "A1", ...JSON.parse(body) }];
    plan = {
      ...plan,
      schedule: { ...plan.schedule, E1: { monday: [{ start: "08:30", end: "10:30" }] } },
      absent_hours: { E1: [{ day: "monday", start: "10:30", end: "12:30" }] },
    };
    return absences[0];
  };
  render(<App />);
  await click("Ajouter une absence");
  fireEvent.click(screen.getByRole("checkbox", { name: "Quelques heures seulement" }));
  expect(screen.queryByLabelText("Dernier jour (inclus)")).toBeNull();
  fireEvent.change(screen.getByLabelText("De"), { target: { value: "10:30" } });
  fireEvent.change(screen.getByLabelText("À"), { target: { value: "10:00" } });
  await click("Enregistrer");
  await screen.findByText("L'heure de fin doit être après l'heure de début.");
  fireEvent.change(screen.getByLabelText("À"), { target: { value: "12:30" } });
  await click("Enregistrer");

  await screen.findByText(/^Sam : congés, le .*, de 10h30 à 12h30$/);
  expect(absences[0]).toMatchObject({ start_date: monday, end_date: monday });
  expect(await shift("8h30 – 10h30")).toBeDefined();
  expect(screen.getByText("absent·e : 10h30 – 12h30")).toBeDefined();
});

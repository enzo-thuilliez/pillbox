import type { Conflict, Employee, Rule } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RulesScreen } from "./RulesScreen";
import { describeConflict, describeRule } from "./rules";
import { Toaster } from "./ui/Toaster";

const person = (id: string, name: string, active = true): Employee => ({
  id,
  name,
  active,
  role: "technician",
  hours_a: 35,
  hours_b: 35,
  notes: "",
});
const late: Extract<Rule, { type: "not_after" }> = {
  id: "R1",
  employee_id: "E1",
  type: "not_after",
  time: "18:00",
  priority: "high",
  days: ["tuesday", "monday"],
  week: "A",
  active: true,
};
const present: Omit<Extract<Rule, { type: "must_be_present" }>, "id"> = {
  employee_id: "E1",
  type: "must_be_present",
  moment: "all_day",
  priority: "mandatory",
  days: ["monday"],
  week: null,
  active: true,
};
let rules: Rule[];
const sent: { method: string; url: string; body: unknown }[] = [];

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  rules = [late];
  sent.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (url, init) => {
      const method = init?.method ?? "GET";
      if (url === "/api/employees") {
        return Response.json([
          person("E1", "Sam"),
          person("E2", "Lou"),
          person("E3", "Max", false),
        ]);
      }
      if (method === "GET") return Response.json(rules);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      sent.push({ method, url: String(url), body });
      const id = method === "POST" ? "R2" : String(url).split("/").at(-1);
      rules = rules.filter((rule) => rule.id !== id);
      if (method === "DELETE") return new Response(null, { status: 204 });
      rules = [...rules, { id, ...body }];
      return Response.json({ id, ...body });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sentence = "Ne travaille pas après 18h, lundi et mardi, semaine A";
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("rules read as plain French", () => {
  const { type: _type, time: _time, ...rule } = late;
  const common = { ...rule, days: [], week: null };
  expect(describeRule(late)).toBe(sentence);
  expect(describeRule({ ...common, type: "unavailable", moment: "afternoon" })).toBe(
    "Indisponible l'après-midi, tous les jours",
  );
  expect(describeRule({ ...common, type: "max_daily_hours", hours: 7.5 })).toBe(
    "Au plus 7,5 h par jour, tous les jours",
  );
  expect(describeRule({ ...common, type: "day_off", days: ["friday"] })).toBe(
    "Ne travaille pas, vendredi",
  );
});

test("adds a rule with only the parameter of its type", async () => {
  render(<RulesScreen />);
  await screen.findByText(sentence);
  expect(screen.queryByText("Max")).toBeNull();
  click("Ajouter une règle pour Lou");
  fireEvent.click(screen.getByRole("radio", { name: "Maximum d'heures par jour" }));
  fireEvent.change(screen.getByLabelText("Heures par jour"), { target: { value: "6.5" } });
  fireEvent.click(screen.getByLabelText("Jeudi"));
  expect(screen.getByText("« Au plus 6,5 h par jour, jeudi »")).toBeDefined();
  click("Enregistrer");
  const lou = within(await screen.findByRole("region", { name: "Lou" }));
  await lou.findByText("Au plus 6,5 h par jour, jeudi");
  expect(sent).toEqual([
    {
      method: "POST",
      url: "/api/rules",
      body: {
        employee_id: "E2",
        type: "max_daily_hours",
        hours: 6.5,
        priority: "mandatory",
        days: ["thursday"],
        week: null,
        active: true,
      },
    },
  ]);
});

test("switches a rule off, edits it without switching it back on, deletes it", async () => {
  render(
    <>
      <RulesScreen />
      <Toaster />
    </>,
  );
  await screen.findByText(sentence);
  click(`Désactiver : ${sentence}`);
  await screen.findByText("Désactivée");

  click(`Modifier : ${sentence}`);
  fireEvent.change(screen.getByLabelText("Heure"), { target: { value: "17:30" } });
  click("Enregistrer");
  const edited = sentence.replace("18h", "17h30");
  await screen.findByText(edited);
  expect(screen.getByText("Désactivée")).toBeDefined();

  click(`Supprimer : ${edited}`);
  await vi.waitFor(() => expect(sent.at(-1)?.method).toBe("DELETE"));
  // No question before, a way back after.
  fireEvent.click(await screen.findByRole("button", { name: "Annuler la suppression" }));
  await screen.findByText("La règle est de retour.");
  expect(sent.at(-1)).toMatchObject({ method: "POST", body: { time: "17:30", active: false } });
  expect(screen.getByRole("button", { name: `Modifier : ${edited}` })).toBeDefined();
});

test("warns about a contradictory rule, saves it if asked again, then keeps the warning", async () => {
  rules = [{ ...present, id: "R1" }];
  render(<RulesScreen />);
  await screen.findByText("Doit travailler dans la journée, lundi");
  expect(screen.queryByRole("region", { name: "Règles contradictoires" })).toBeNull();

  click("Ajouter une règle pour Sam");
  fireEvent.click(screen.getByRole("radio", { name: "Jour de repos" }));
  fireEvent.click(screen.getByLabelText("Lundi"));
  click("Enregistrer");
  const issue = "Sam doit être là lundi, mais ses autres règles l'empêchent de travailler";
  expect((await screen.findByRole("alert")).textContent).toContain(issue);
  expect(sent).toEqual([]);

  click("Enregistrer");
  const panel = await screen.findByRole("region", { name: "Règles contradictoires" });
  expect(panel.textContent).toContain(issue);
  expect(sent).toHaveLength(1);

  click("Désactiver : Ne travaille pas, lundi");
  await vi.waitFor(() =>
    expect(screen.queryByRole("region", { name: "Règles contradictoires" })).toBeNull(),
  );
});

test("filters the rules, and a contradiction leads to its person", async () => {
  rules = [
    late,
    { ...present, id: "R2" },
    { ...present, id: "R3", type: "unavailable", moment: "all_day" },
    { ...late, id: "R4", employee_id: "E2", active: false },
  ];
  render(<RulesScreen />);
  const filter = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
  const shown = () =>
    screen.getAllByRole("region").flatMap((region) => region.getAttribute("aria-label") ?? []);
  await screen.findByRole("radio", { name: "Toutes 4" });
  filter("Désactivées 1");
  expect(shown()).toEqual(["Règles contradictoires", "Lou"]);
  filter("Préférences 1");
  expect(shown()).toEqual(["Règles contradictoires", "Sam"]);
  const sam = within(screen.getByRole("region", { name: "Sam" }));
  expect(sam.getAllByRole("listitem")).toHaveLength(1);

  filter("Désactivées 1");
  click("Voir les règles de Sam");
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Sam" }));
});

test("a switch that the server refuses goes back", async () => {
  render(
    <>
      <RulesScreen />
      <Toaster />
    </>,
  );
  await screen.findByText(sentence);
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 500 }));
  click(`Désactiver : ${sentence}`);
  expect(screen.getByRole("button", { name: `Réactiver : ${sentence}` })).toBeDefined();
  await screen.findByText("La règle n'a pas changé.");
  expect(screen.getByRole("button", { name: `Désactiver : ${sentence}` })).toBeDefined();
});

test("conflicts read as plain French", () => {
  const read = (conflict: Conflict) => describeConflict(conflict, () => "Sam");
  const both = { employee_id: "E1", contract: 35, weeks: ["A", "B"] } as const;
  expect(read({ ...both, weeks: ["A"], type: "hours", most: 27.5 })).toBe(
    "Les règles de Sam laissent au plus 27,5 h en semaine A, pour un contrat de 35 h.",
  );
  const slot = { type: "staff", day: "thursday", start: "13:00", end: "19:30" } as const;
  const weeks: Conflict["weeks"] = ["A", "B"];
  expect(read({ ...slot, weeks, who: "pharmacist", available: 0, needed: 1 })).toBe(
    "Les règles ne laissent aucun·e pharmacien·ne jeudi de 13h à 19h30.",
  );
  expect(read({ ...slot, weeks, who: "staff", available: 1, needed: 2 })).toBe(
    "Les règles laissent 1 personne jeudi de 13h à 19h30, et il en faut 2.",
  );
});

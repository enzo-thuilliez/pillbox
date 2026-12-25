import { expect, test } from "vitest";
import { type Employee, findConflicts, type Role, type RuleInput, ruleInputSchema } from "../src";
import cases from "./conflicts.json";

// The team of the solver's golden week: test_conflicts.py checks the same cases on it.
const team = (
  [
    ["E1", "pharmacist", 35],
    ["E2", "pharmacist", 28],
    ["E3", "pharmacist", 21],
    ["E4", "technician", 35],
    ["E5", "technician", 35],
    ["E6", "technician", 30],
    ["E7", "technician", 24.5],
    ["E8", "student", 8],
  ] satisfies [string, Role, number][]
).map(
  ([id, role, hours]): Employee => ({
    id,
    role,
    name: id,
    hours_a: hours,
    hours_b: hours,
    active: true,
    notes: "",
  }),
);
const mandatory = (rule: object, changes: Partial<RuleInput> = {}) =>
  ruleInputSchema.parse({ priority: "mandatory", week: null, active: true, ...rule, ...changes });

test.each(cases)("$name", ({ rules, conflicts }) => {
  const found = findConflicts(
    team,
    rules.map((rule) => mandatory(rule)),
  );
  expect(found.map(({ type }) => type)).toEqual(conflicts);
});

const dayOff = { employee_id: "E4", type: "day_off", days: ["monday"] };
const present = { ...dayOff, type: "must_be_present", moment: "all_day" };

test("preferences, switched-off rules and other weeks cause no conflict", () => {
  for (const changes of [{ priority: "high" }, { active: false }, { week: "B" }] as const) {
    expect(
      findConflicts(team, [mandatory(present, { week: "A" }), mandatory(dayOff, changes)]),
    ).toEqual([]);
  }
});

test("people who left or work fixed hours are not placed, so their rules do not matter", () => {
  const rules = [mandatory(present), mandatory(dayOff)];
  for (const change of [{ active: false }, { role: "packer" }] as const) {
    const others = team.map((person) => (person.id === "E4" ? { ...person, ...change } : person));
    expect(findConflicts(others, rules)).toEqual([]);
  }
});

test("says which weeks, and how much is missing", () => {
  const people = team.map((person) => (person.id === "E4" ? { ...person, hours_b: 28 } : person));
  const short = mandatory({ employee_id: "E4", type: "max_daily_hours", hours: 5, days: [] });
  expect(findConflicts(people, [short])).toEqual([
    { type: "hours", employee_id: "E4", contract: 35, most: 30, weeks: ["A"] },
  ]);
  const away = ["E1", "E2", "E3"].map((employee_id) =>
    mandatory({ employee_id, type: "unavailable", moment: "afternoon", days: ["thursday"] }),
  );
  expect(findConflicts(team, away)).toEqual([
    {
      type: "staff",
      who: "pharmacist",
      day: "thursday",
      start: "13:00",
      end: "19:30",
      available: 0,
      needed: 1,
      weeks: ["A", "B"],
    },
  ]);
});

test("a team too small without any rule is not a conflict between rules", () => {
  expect(findConflicts(team.slice(3, 4), [mandatory({ ...dayOff, days: ["friday"] })])).toEqual([]);
});

import type { Explanation, Rule } from "@pillbox/schema";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { NoSchedule } from "./NoSchedule";

const rule: Rule = {
  id: "R1",
  employee_id: "E1",
  type: "day_off",
  priority: "mandatory",
  days: ["tuesday", "friday"],
  week: null,
  active: true,
};
const nothing: Explanation = { status: "optimal", rules: [], hours: [], staff: [] };
const show = (explanation: Partial<Explanation>) =>
  render(
    <NoSchedule
      explanation={{ ...nothing, ...explanation }}
      rules={[rule]}
      busy={false}
      onAcceptHours={() => {}}
      nameOf={(id) => ({ E1: "Sam", E2: "Lou" })[id]}
    />,
  );
const items = () => screen.getAllByRole("listitem").map((item) => item.textContent);

afterEach(cleanup);

test("says in French what would have to give", () => {
  show({
    status: "feasible",
    rules: [{ rule_id: "R1", days: ["tuesday"] }],
    hours: [
      { employee_id: "E1", extra_hours: 7.5 },
      { employee_id: "E2", extra_hours: -1 },
    ],
    staff: [
      { who: "pharmacist", day: "monday", start: "08:30", end: "12:30", missing: 1 },
      { who: "staff", day: "monday", start: "19:00", end: "19:30", missing: 2 },
    ],
  });
  expect(items()).toEqual([
    "Lever une règle de Sam pour mardi : « Ne travaille pas, mardi et vendredi »",
    "Faire travailler Sam 7,5 h de plus que prévu",
    "Faire travailler Lou 1 h de moins que prévu",
    "Trouver un·e pharmacien·ne en renfort lundi, de 8h30 à 12h30",
    "Trouver 2 personnes en renfort lundi, de 19h à 19h30",
  ]);
  expect(screen.getByText(/plus petit existe peut-être/)).toBeDefined();
});

test("does not invent a cause when none was found", () => {
  show({});
  expect(screen.getByText(/seulement manqué de temps/)).toBeDefined();
  expect(screen.queryByRole("button")).toBeNull();
  cleanup();
  show({ status: "timeout" });
  expect(screen.getByText(/pas été trouvée à temps/)).toBeDefined();
});

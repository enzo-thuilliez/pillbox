import { expect, test } from "vitest";
import { changedWeeks } from "./events";

const drawn = (event: Parameters<typeof changedWeeks>[0]) =>
  changedWeeks(event).map(({ monday, days }) => [
    monday,
    days.map((halves) => halves.map((slot) => (slot === "changed" ? "x" : ".")).join("")).join(" "),
  ]);

test("draws the half-days a request touches, week by week", () => {
  const sick = { employee_id: "E1", type: "sick" } as const;
  expect(
    drawn({
      type: "absence",
      data: { ...sick, start_date: "2027-01-08", end_date: "2027-01-11" },
    }),
  ).toEqual([
    ["2027-01-04", ".. .. .. .. xx xx"],
    ["2027-01-11", "xx .. .. .. .. .."],
  ]);
  expect(
    drawn({ type: "peak", data: { date: "2027-01-05", start: "14:00", end: "18:00", staff: 4 } }),
  ).toEqual([["2027-01-04", ".. .x .. .. .. .."]]);
  expect(
    drawn({
      type: "swap",
      data: {
        employee_id: "E1",
        date: "2027-01-07",
        other_employee_id: "E2",
        other_date: "2027-01-04",
      },
    }),
  ).toEqual([["2027-01-04", "xx .. .. xx .. .."]]);
});

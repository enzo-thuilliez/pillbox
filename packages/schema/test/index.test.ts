import { expect, test } from "vitest";
import {
  absenceInputSchema,
  dayShiftsSchema,
  employeeInputSchema,
  ruleInputSchema,
} from "../src/index";

const rule = { employee_id: "E1", priority: "high", days: [], week: null, active: true };

test("each rule type requires its own parameter", () => {
  expect(ruleInputSchema.safeParse({ ...rule, type: "day_off" }).success).toBe(true);
  expect(ruleInputSchema.safeParse({ ...rule, type: "not_after" }).success).toBe(false);
  expect(ruleInputSchema.safeParse({ ...rule, type: "not_after", time: "18:00" }).success).toBe(
    true,
  );
  expect(ruleInputSchema.safeParse({ ...rule, type: "not_after", time: "18:15" }).success).toBe(
    false,
  );
});

test("an absence cannot end before it starts", () => {
  const absence = { employee_id: "E1", type: "sick", start_date: "2026-03-02" };
  expect(absenceInputSchema.safeParse({ ...absence, end_date: "2026-03-02" }).success).toBe(true);
  expect(absenceInputSchema.safeParse({ ...absence, end_date: "2026-03-01" }).success).toBe(false);
});

test("contract hours are on the half-hour grid", () => {
  const sam = { name: "Sam", role: "technician", hours_b: 35, active: true, notes: "" };
  expect(employeeInputSchema.safeParse({ ...sam, hours_a: 34.5 }).success).toBe(true);
  expect(employeeInputSchema.safeParse({ ...sam, hours_a: 34.2 }).success).toBe(false);
});

test("a day has at most two shifts, in order, with a break", () => {
  const valid = (...shifts: [string, string][]) =>
    dayShiftsSchema.safeParse(shifts.map(([start, end]) => ({ start, end }))).success;
  expect(valid()).toBe(true);
  expect(valid(["08:30", "12:30"], ["14:00", "18:00"])).toBe(true);
  expect(valid(["14:00", "18:00"], ["08:30", "12:30"])).toBe(false);
  expect(valid(["08:30", "12:30"], ["12:30", "18:00"])).toBe(false);
  expect(valid(["12:30", "08:30"])).toBe(false);
  expect(valid(["08:30", "10:30"], ["11:00", "13:00"], ["14:00", "16:00"])).toBe(false);
});

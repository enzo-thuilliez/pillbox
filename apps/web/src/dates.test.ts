import { expect, test } from "vitest";
import { addDays, currentMonday } from "./dates";

test("the week to plan is this one, or the next one on a Sunday", () => {
  expect(currentMonday(new Date(2027, 0, 4))).toBe("2027-01-04");
  expect(currentMonday(new Date(2027, 0, 9, 23, 59))).toBe("2027-01-04");
  expect(currentMonday(new Date(2027, 0, 10))).toBe("2027-01-11");
});

test("adding a week keeps the weekday across a change of year or of time", () => {
  expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
  expect(addDays("2026-03-23", 7)).toBe("2026-03-30");
});

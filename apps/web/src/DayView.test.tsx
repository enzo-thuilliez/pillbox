import type { Employee, WeekSchedule } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { DayView } from "./DayView";

afterEach(cleanup);

const person = (id: string, name: string): Employee => ({
  id,
  name,
  role: "technician",
  hours_a: 4,
  hours_b: 4,
  active: true,
  notes: "",
});
const morning = [{ start: "08:30", end: "12:30" }];
const before: WeekSchedule = { E1: { monday: morning }, E2: {} };

test("a phone shows one day at a time, and marks the days that change", () => {
  render(
    <DayView
      employees={[person("E1", "Sam"), person("E2", "Lou")]}
      schedule={{ E1: {}, E2: { tuesday: morning } }}
      before={before}
      week="A"
      monday="2020-01-06"
    />,
  );
  expect(screen.getByRole("status").textContent).toBe("Lundi : 0 personne sur 2");
  expect(screen.getByText("avant : 8h30 – 12h30")).toBeDefined();
  expect(screen.getAllByRole("radio", { name: /avec des changements/ })).toHaveLength(2);

  fireEvent.click(screen.getByRole("radio", { name: /^Mardi/ }));
  expect(screen.getByRole("status").textContent).toBe("Mardi : 1 personne sur 2");
  expect(screen.getByText("avant : repos")).toBeDefined();
});

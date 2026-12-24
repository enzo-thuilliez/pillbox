import type { Employee, WeekPlan, WeekSchedule } from "@pillbox/schema";
import { expect, test } from "vitest";
import { datedWeekSheet, weekSheet } from "./excel";

const sam: Employee = {
  id: "E1",
  name: "Sam",
  role: "technician",
  hours_a: 7.5,
  hours_b: 0,
  active: true,
  notes: "",
};
const valuesOf = ({ data }: ReturnType<typeof weekSheet>) =>
  data.map((row) =>
    row.map((cell) => (cell && typeof cell === "object" && "value" in cell ? cell.value : cell)),
  );

test("each employee has a row of start times above a row of end times", () => {
  const schedule: WeekSchedule = {
    E1: {
      monday: [
        { start: "08:30", end: "12:30" },
        { start: "14:00", end: "15:00" },
      ],
      tuesday: [{ start: "14:00", end: "16:30" }],
    },
  };
  const values = valuesOf(weekSheet([sam], { name: "Semaine A", title: "Planning", schedule }));
  expect(values[3]).toEqual(["Sam", "8h30", "14h", "", "14h", ...Array(8).fill(""), "7,5 h"]);
  expect(values[4]).toEqual(["", "12h30", "15h", "", "16h30", ...Array(8).fill(""), ""]);
});

test("a dated week shows its dates, the closed days and who is away", () => {
  const plan: WeekPlan = {
    monday: "2026-12-21",
    week: "A",
    schedule: {
      E1: {
        // Cut in three by a few hours away.
        monday: [
          { start: "08:30", end: "10:30" },
          { start: "11:30", end: "13:30" },
          { start: "16:00", end: "18:00" },
        ],
        tuesday: [{ start: "09:00", end: "12:00" }],
      },
    },
    closed_days: ["friday"],
    absent_days: { E1: ["tuesday"] },
    absent_hours: {},
    extra_hours: {},
    applied: true,
  };
  const values = valuesOf(datedWeekSheet([sam], plan));
  expect(values[0]).toEqual(["Planning, semaine du 21 décembre 2026"]);
  expect(values[1]?.slice(0, 4)).toEqual(["Employé", "Lundi 21", null, "Mardi 22"]);
  expect(values[3]).toEqual([
    ...["Sam", "8h30", "11h30 / 16h", "Absent·e", null, "", "", "", ""],
    ...["Fermé", null, "", "", "6 h"],
  ]);
  expect(values[4]?.slice(0, 5)).toEqual(["", "10h30", "13h30 / 18h", "", null]);
});

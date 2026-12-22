import type { Employee, Schedule } from "@pillbox/schema";
import { expect, test } from "vitest";
import { weekSheet } from "./excel";

test("each employee has a row of start times above a row of end times", () => {
  const sam: Employee = {
    id: "E1",
    name: "Sam",
    role: "technician",
    hours_a: 7.5,
    hours_b: 0,
    active: true,
    notes: "",
  };
  const schedule: Schedule = {
    A: {
      E1: {
        monday: [
          { start: "08:30", end: "12:30" },
          { start: "14:00", end: "15:00" },
        ],
        tuesday: [{ start: "14:00", end: "16:30" }],
      },
    },
    B: {},
  };
  const { sheet, data } = weekSheet([sam], schedule, "A");
  const values = data.map((row) =>
    row.map((cell) => (cell && typeof cell === "object" && "value" in cell ? cell.value : cell)),
  );
  expect(sheet).toBe("Semaine A");
  expect(values[3]).toEqual(["Sam", "8h30", "14h", "", "14h", ...Array(8).fill(""), "7,5 h"]);
  expect(values[4]).toEqual(["", "12h30", "15h", "", "16h30", ...Array(8).fill(""), ""]);
});

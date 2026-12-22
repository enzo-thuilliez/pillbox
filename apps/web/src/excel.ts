import { daySchema, type Employee, type Schedule, type Week, weekSchema } from "@pillbox/schema";
import writeExcelFile, { type Row, type Sheet } from "write-excel-file/browser";
import { DAY_LABELS } from "./labels";
import { formatHours, formatTime, splitDay, weekHours } from "./shifts";

const GREEN = "#1B7A43";
const days = daySchema.options;

/** Same layout as the pharmacy's own spreadsheet: a row of start times above a row of end times. */
export function weekSheet(employees: Employee[], schedule: Schedule, week: Week) {
  const header = { fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: GREEN } as const;
  const subheader = { fontWeight: "bold", backgroundColor: "#E8F5EE", align: "center" } as const;
  const cell = { align: "center", borderStyle: "thin", borderColor: "#BBBBBB" } as const;

  const data: Row[] = [
    [
      {
        value: `Planning, semaine ${week}`,
        columnSpan: 2 + days.length * 2,
        align: "center",
        fontWeight: "bold",
        fontSize: 14,
        textColor: GREEN,
      },
    ],
    [
      { value: "Employé", ...header },
      ...days.flatMap((day) => [
        { value: DAY_LABELS[day], columnSpan: 2, align: "center" as const, ...header },
        null,
      ]),
      { value: "Total", ...header },
    ],
    [
      { value: "", ...subheader },
      ...days.flatMap(() => [
        { value: "Matin", ...subheader },
        { value: "AM", ...subheader },
      ]),
      { value: "", ...subheader },
    ],
  ];

  employees.forEach((employee, index) => {
    const style = index % 2 === 0 ? { ...cell, backgroundColor: "#F5F9F6" } : cell;
    const shifts = days.flatMap((day) => splitDay(schedule[week][employee.id]?.[day]));
    const total = formatHours(weekHours(schedule, week, employee.id));
    data.push(
      [
        { value: employee.name, ...style, align: "left", fontWeight: "bold" },
        ...shifts.map((shift) => ({ value: shift ? formatTime(shift.start) : "", ...style })),
        { value: total, ...style, fontWeight: "bold", textColor: GREEN },
      ],
      [
        { value: "", ...style },
        ...shifts.map((shift) => ({ value: shift ? formatTime(shift.end) : "", ...style })),
        { value: "", ...style },
      ],
    );
  });

  return {
    sheet: `Semaine ${week}`,
    data,
    columns: [{ width: 16 }, ...days.flatMap(() => [{ width: 8 }, { width: 8 }]), { width: 12 }],
    orientation: "landscape",
  } satisfies Sheet<Blob>;
}

export const scheduleWorkbook = (employees: Employee[], schedule: Schedule) =>
  writeExcelFile(weekSchema.options.map((week) => weekSheet(employees, schedule, week)));

export const downloadSchedule = (employees: Employee[], schedule: Schedule) =>
  scheduleWorkbook(employees, schedule).toFile("planning.xlsx");

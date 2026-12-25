import {
  type Day,
  daySchema,
  type Employee,
  type Schedule,
  type Shift,
  type WeekPlan,
  type WeekSchedule,
  weekSchema,
} from "@pillbox/schema";
import writeExcelFile, { type Row, type Sheet } from "write-excel-file/browser";
import { addDays, formatLongDate } from "./dates";
import { DAY_LABELS } from "./labels";
import { formatHours, formatTime, splitDay, weekHours } from "./shifts";

const GREEN = "#1B7A43";
const days = daySchema.options;

interface Page {
  /** Name of the sheet. */
  name: string;
  title: string;
  schedule: WeekSchedule;
  /** The Monday of a dated week, to show the dates. */
  monday?: string;
  closedDays?: Day[];
  absentDays?: Record<string, Day[]>;
}

/** Same layout as the pharmacy's own spreadsheet: a row of start times above a row of end times. */
export function weekSheet(employees: Employee[], page: Page) {
  const { name, title, schedule, monday, closedDays = [], absentDays = {} } = page;
  const header = { fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: GREEN } as const;
  const subheader = { fontWeight: "bold", backgroundColor: "#E8F5EE", align: "center" } as const;
  const cell = { align: "center", borderStyle: "thin", borderColor: "#BBBBBB" } as const;

  const data: Row[] = [
    [
      {
        value: title,
        columnSpan: 2 + days.length * 2,
        align: "center",
        fontWeight: "bold",
        fontSize: 14,
        textColor: GREEN,
      },
    ],
    [
      { value: "Employé", ...header },
      ...days.flatMap((day, index) => [
        {
          value: monday
            ? `${DAY_LABELS[day]} ${Number(addDays(monday, index).slice(8))}`
            : DAY_LABELS[day],
          columnSpan: 2,
          align: "center" as const,
          ...header,
        },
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
    const away = absentDays[employee.id] ?? [];
    /** The two cells of each day, for one end of the shifts. */
    const times = (end: keyof Shift) =>
      days.flatMap((day) => {
        const reason = closedDays.includes(day) ? "Fermé" : away.includes(day) && "Absent·e";
        if (reason) {
          const value = end === "start" ? reason : "";
          return [{ value, columnSpan: 2, ...style, textColor: "#5B6F64" }, null];
        }
        const shifts = schedule[employee.id]?.[day] ?? [];
        const [morning, afternoon] = splitDay(shifts);
        // A few hours away can cut a day into three.
        return [[morning], [afternoon, ...shifts.slice(2)]].map((half) => ({
          value: half.flatMap((shift) => (shift ? formatTime(shift[end]) : [])).join(" / "),
          ...style,
        }));
      });
    const total = formatHours(weekHours(schedule, employee.id, [...closedDays, ...away]));
    data.push(
      [
        { value: employee.name, ...style, align: "left", fontWeight: "bold" },
        ...times("start"),
        { value: total, ...style, fontWeight: "bold", textColor: GREEN },
      ],
      [{ value: "", ...style }, ...times("end"), { value: "", ...style }],
    );
  });

  return {
    sheet: name,
    data,
    columns: [{ width: 16 }, ...days.flatMap(() => [{ width: 8 }, { width: 8 }]), { width: 12 }],
    orientation: "landscape",
  } satisfies Sheet<Blob>;
}

export const scheduleWorkbook = (employees: Employee[], schedule: Schedule) =>
  writeExcelFile(
    weekSchema.options.map((week) =>
      weekSheet(employees, {
        name: `Semaine ${week}`,
        title: `Planning, semaine ${week}`,
        schedule: schedule[week],
      }),
    ),
  );

export const downloadSchedule = (employees: Employee[], schedule: Schedule) =>
  scheduleWorkbook(employees, schedule).toFile("planning.xlsx");

/** The week as it is in force. It says who is away, never why: the sheet goes up on a wall. */
export const datedWeekSheet = (employees: Employee[], plan: WeekPlan) =>
  weekSheet(employees, {
    name: `Semaine du ${plan.monday}`,
    title: `Planning, semaine du ${formatLongDate(plan.monday)}`,
    schedule: plan.schedule,
    monday: plan.monday,
    closedDays: plan.closed_days,
    absentDays: plan.absent_days,
  });

export const downloadWeek = (employees: Employee[], plan: WeekPlan) =>
  writeExcelFile([datedWeekSheet(employees, plan)]).toFile(`planning-${plan.monday}.xlsx`);

import type { Employee, Schedule, Shift, Week } from "@pillbox/schema";

const toHours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;

/** "08:30" → "8h30", "14:00" → "14h" */
export const formatTime = (time: string) =>
  `${Number(time.slice(0, 2))}h${time.endsWith("00") ? "" : time.slice(3)}`;

export const formatHours = (hours: number) => `${hours.toLocaleString("fr-FR")} h`;

export function weekHours(schedule: Schedule, week: Week, employeeId: string): number {
  return Object.values(schedule[week][employeeId] ?? {})
    .flat()
    .reduce((total, shift) => total + toHours(shift.end) - toHours(shift.start), 0);
}

export const contractHours = (employee: Employee, week: Week) =>
  week === "A" ? employee.hours_a : employee.hours_b;

/** Places a day's shifts in the morning and afternoon columns. */
export function splitDay(shifts: Shift[] = []): [Shift | undefined, Shift | undefined] {
  const [first, second] = shifts;
  if (first && !second && first.start >= "13:00") return [undefined, first];
  return [first, second];
}

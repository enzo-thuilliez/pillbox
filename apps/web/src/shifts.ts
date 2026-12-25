import {
  type Day,
  daySchema,
  type Employee,
  type Shift,
  type Week,
  type WeekSchedule,
} from "@pillbox/schema";

const toHours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;

/** "08:30" → "8h30", "14:00" → "14h" */
export const formatTime = (time: string) =>
  `${Number(time.slice(0, 2))}h${time.endsWith("00") ? "" : time.slice(3)}`;

export const formatHours = (hours: number) => `${hours.toLocaleString("fr-FR")} h`;

/** Hours planned in the week, without the days away. */
export function weekHours(
  schedule: WeekSchedule,
  employeeId: string,
  absentDays: Day[] = [],
): number {
  return daySchema.options
    .filter((day) => !absentDays.includes(day))
    .flatMap((day) => schedule[employeeId]?.[day] ?? [])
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

export const formatShift = ({ start, end }: Shift) => `${formatTime(start)} – ${formatTime(end)}`;
export const formatShifts = (shifts: Shift[]) => shifts.map(formatShift).join(", ") || "repos";

export const sameShifts = (a: Shift[], b: Shift[]) => formatShifts(a) === formatShifts(b);

/** How many working days differ, and for how many people. Days away do not count. */
export function countChanges(
  before: WeekSchedule,
  after: WeekSchedule,
  absentDays: Record<string, Day[]>,
): { days: number; people: number } {
  const perPerson = Object.keys({ ...before, ...after }).map(
    (id) =>
      daySchema.options.filter(
        (day) =>
          !absentDays[id]?.includes(day) &&
          !sameShifts(before[id]?.[day] ?? [], after[id]?.[day] ?? []),
      ).length,
  );
  return {
    days: perPerson.reduce((total, days) => total + days, 0),
    people: perPerson.filter((days) => days > 0).length,
  };
}

/** Every half-hour from 7:00 to 21:00: wider than opening hours, for staff with fixed hours. */
export const TIMES = Array.from({ length: 29 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 ? "30" : "00"}`;
});

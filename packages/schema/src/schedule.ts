import { z } from "zod";
import { type Day, halfHourSchema, type Week } from "./common";

/** One continuous working block. "HH:MM" strings compare in time order. */
export const shiftSchema = z
  .strictObject({ start: halfHourSchema, end: halfHourSchema })
  .refine((shift) => shift.start < shift.end, {
    path: ["end"],
    message: "a shift must end after it starts",
  });
export type Shift = z.infer<typeof shiftSchema>;

/** What is left of the shifts once `away` is taken out. */
export const cutShifts = (shifts: Shift[], away: Shift): Shift[] =>
  shifts.flatMap((shift) => {
    if (shift.end <= away.start || shift.start >= away.end) return [shift];
    return [
      { start: shift.start, end: away.start },
      { start: away.end, end: shift.end },
    ].filter((part) => part.start < part.end);
  });

/** One employee's day: at most two shifts, in order, with a break in between. */
export const dayShiftsSchema = z
  .array(shiftSchema)
  .max(2)
  .refine(([first, second]) => !first || !second || first.end < second.start, {
    message: "shifts must be in order, with a break in between",
  });

/** Shifts by employee ID, then by day. A day without shifts may be missing. */
export type WeekSchedule = Record<string, Partial<Record<Day, Shift[]>>>;

/** The reference schedule: the one in force, for both weeks of the cycle. */
export type Schedule = Record<Week, WeekSchedule>;

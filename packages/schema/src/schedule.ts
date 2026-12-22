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

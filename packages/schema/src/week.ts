import { z } from "zod";
import { type Day, employeeIdSchema, type Week } from "./common";
import type { WeekSchedule } from "./schedule";
import { type AbsentHours, extraHoursSchema, type Objective, type SolveResponse } from "./solver";

/** A week is identified by its Monday. */
export const mondaySchema = z.iso
  .date()
  .refine((date) => new Date(date).getUTCDay() === 1, "must be a Monday");

/** Which weeks are A: the one that starts on this Monday, and every second one from there. */
export const cycleSchema = z.strictObject({ week_a_monday: mondaySchema });
export type Cycle = z.infer<typeof cycleSchema>;

/** Opens a public holiday, or closes any other day. */
export const dayStatusSchema = z.strictObject({ closed: z.boolean() });

/** The most hours a person may work in one week, by French law. */
export const MAX_WEEK_HOURS = 48;

/** Hours the user accepts for one week, on top of those already accepted. */
export const acceptHoursSchema = z
  .array(z.strictObject({ employee_id: employeeIdSchema, extra_hours: extraHoursSchema }))
  .min(1)
  .max(50);
export type AcceptHours = z.infer<typeof acceptHoursSchema>;

/** A dated week: the reference schedule, or the option applied on top of it. */
export interface WeekPlan {
  monday: string;
  week: Week;
  schedule: WeekSchedule;
  /** Public holidays, unless opened, and the days the user closed. The schedule leaves them out. */
  closed_days: Day[];
  /** Days away, by employee ID. */
  absent_days: Record<string, Day[]>;
  /** Parts of days away, by employee ID. The schedule leaves them out. */
  absent_hours: Record<string, AbsentHours[]>;
  /** Hours accepted for this week on top of the contract, by employee ID; negative for fewer. */
  extra_hours: Record<string, number>;
  /** Whether an option was applied, and can be undone. */
  applied: boolean;
}

/** One of the solver's answers for a dated week. Without a schedule, the status says why. */
export type Option = Omit<SolveResponse, "met_preferences"> & { objective: Objective };

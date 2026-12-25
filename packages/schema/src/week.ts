import { z } from "zod";
import type { Day, Week } from "./common";
import type { WeekSchedule } from "./schedule";
import type { AbsentHours, Objective, SolveResponse } from "./solver";

/** A week is identified by its Monday. */
export const mondaySchema = z.iso
  .date()
  .refine((date) => new Date(date).getUTCDay() === 1, "must be a Monday");

/** Which weeks are A: the one that starts on this Monday, and every second one from there. */
export const cycleSchema = z.strictObject({ week_a_monday: mondaySchema });
export type Cycle = z.infer<typeof cycleSchema>;

/** A dated week: the reference schedule, or the option applied on top of it. */
export interface WeekPlan {
  monday: string;
  week: Week;
  schedule: WeekSchedule;
  /** Days away, by employee ID. */
  absent_days: Record<string, Day[]>;
  /** Parts of days away, by employee ID. The schedule leaves them out. */
  absent_hours: Record<string, AbsentHours[]>;
  /** Whether an option was applied, and can be undone. */
  applied: boolean;
}

/** One of the solver's answers for a dated week. Without a schedule, the status says why. */
export type Option = Omit<SolveResponse, "met_preferences"> & { objective: Objective };

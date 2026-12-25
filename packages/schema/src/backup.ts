import { z } from "zod";
import { absenceInputSchema } from "./absence";
import { absenceIdSchema, employeeIdSchema, openDateSchema, ruleIdSchema } from "./common";
import { employeeInputSchema } from "./employee";
import { peakInputSchema } from "./peak";
import { ruleInputSchema } from "./rule";
import { extraHoursSchema, weekScheduleSchema } from "./solver";
import { swapInputSchema } from "./swap";
import { cycleSchema, mondaySchema } from "./week";

/**
 * Everything the app stores, in one file. It holds names and notes: it is for the user only, and
 * never enters the repository (ADR-008). Raise `version` when an older file no longer fits.
 */
export const backupSchema = z.strictObject({
  version: z.literal(1),
  exported_at: z.iso.datetime(),
  employees: z.record(employeeIdSchema, employeeInputSchema),
  rules: z.record(ruleIdSchema, ruleInputSchema),
  absences: z.record(absenceIdSchema, absenceInputSchema),
  peaks: z.record(z.string().regex(/^P[0-9]+$/), peakInputSchema),
  swaps: z.record(z.string().regex(/^S[0-9]+$/), swapInputSchema),
  schedule: z.strictObject({ A: weekScheduleSchema, B: weekScheduleSchema }),
  cycle: cycleSchema.nullable(),
  extra_hours: z
    .array(
      z.strictObject({
        monday: mondaySchema,
        employee_id: employeeIdSchema,
        hours: extraHoursSchema,
      }),
    )
    .default([]),
  /** Holidays opened and other days closed. */
  special_days: z.array(z.strictObject({ date: openDateSchema, closed: z.boolean() })).default([]),
  /** Every schedule applied to a dated week, oldest first: the last one of a week is in force. */
  week_versions: z.array(z.strictObject({ monday: mondaySchema, schedule: weekScheduleSchema })),
});
export type Backup = z.infer<typeof backupSchema>;

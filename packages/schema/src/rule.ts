import { z } from "zod";
import {
  daySchema,
  employeeIdSchema,
  halfHourSchema,
  type ruleIdSchema,
  weekSchema,
} from "./common";

/** `mandatory` is a hard constraint; the others are preferences. */
export const prioritySchema = z.enum(["mandatory", "high", "medium", "low"]);
export const momentSchema = z.enum(["all_day", "morning", "afternoon"]);

/** What every rule says, whatever its type. */
export const ruleFields = {
  employee_id: employeeIdSchema,
  priority: prioritySchema,
  /** Empty means every day. */
  days: z.array(daySchema),
  /** Null means both weeks. */
  week: weekSchema.nullable(),
};

/** The rule types, each with its own parameter, on top of the given common fields. */
export const ruleUnion = <Fields extends z.ZodRawShape>(fields: Fields) =>
  z.discriminatedUnion("type", [
    z.strictObject({ ...fields, type: z.literal("unavailable"), moment: momentSchema }),
    z.strictObject({ ...fields, type: z.literal("not_after"), time: halfHourSchema }),
    z.strictObject({ ...fields, type: z.literal("not_before"), time: halfHourSchema }),
    z.strictObject({ ...fields, type: z.literal("day_off") }),
    z.strictObject({
      ...fields,
      type: z.literal("max_daily_hours"),
      hours: z.number().positive().max(12).multipleOf(0.5),
    }),
    z.strictObject({ ...fields, type: z.literal("must_be_present"), moment: momentSchema }),
  ]);

export const ruleInputSchema = ruleUnion({ ...ruleFields, active: z.boolean() });
export type RuleInput = z.infer<typeof ruleInputSchema>;

export type Rule = RuleInput & { id: z.infer<typeof ruleIdSchema> };

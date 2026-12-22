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

const base = z.strictObject({
  employee_id: employeeIdSchema,
  priority: prioritySchema,
  /** Empty means every day. */
  days: z.array(daySchema),
  /** Null means both weeks. */
  week: weekSchema.nullable(),
  active: z.boolean(),
});

const variants = [
  base.extend({ type: z.literal("unavailable"), moment: momentSchema }),
  base.extend({ type: z.literal("not_after"), time: halfHourSchema }),
  base.extend({ type: z.literal("not_before"), time: halfHourSchema }),
  base.extend({ type: z.literal("day_off") }),
  base.extend({
    type: z.literal("max_daily_hours"),
    hours: z.number().positive().max(12).multipleOf(0.5),
  }),
  base.extend({ type: z.literal("must_be_present"), moment: momentSchema }),
] as const;

export const ruleInputSchema = z.discriminatedUnion("type", variants);
export type RuleInput = z.infer<typeof ruleInputSchema>;

export type Rule = RuleInput & { id: z.infer<typeof ruleIdSchema> };

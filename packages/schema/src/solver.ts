import { z } from "zod";
import { daySchema, employeeIdSchema, halfHourSchema, ruleIdSchema, weekSchema } from "./common";
import { roleSchema } from "./employee";
import { ruleFields, ruleUnion } from "./rule";
import { shiftSchema } from "./schedule";

/**
 * Requests and responses of the solver. The Python models must match: `npm test`
 * writes these schemas to solver.schema.json, which the solver's own tests compare with Pydantic.
 */

export const weekScheduleSchema = z.record(
  employeeIdSchema,
  z.partialRecord(daySchema, z.array(shiftSchema)),
);

export const extraHoursSchema = z.number().min(-60).max(60).multipleOf(0.5);

/** Part of a day away. */
export const absentHoursSchema = z.strictObject({
  day: daySchema,
  start: halfHourSchema,
  end: halfHourSchema,
});
export type AbsentHours = z.infer<typeof absentHoursSchema>;

/** Someone the solver places: `packer` staff have fixed hours and are left out. */
const solverEmployeeSchema = z.strictObject({
  id: employeeIdSchema,
  role: roleSchema.exclude(["packer"]),
  contract_hours: z.number().min(0).max(60).multipleOf(0.5),
  /** Accepted by the user for this week, on top of the contract; negative for fewer. */
  extra_hours: extraHoursSchema,
  absent_days: z.array(daySchema),
  absent_hours: z.array(absentHoursSchema).max(100),
});

/** What an option favours. Hard constraints and preferences are the same for all. */
export const objectiveSchema = z.enum(["fewest_changes", "shared_changes", "even_days"]);
export type Objective = z.infer<typeof objectiveSchema>;

export const solveRequestSchema = z.strictObject({
  week: weekSchema,
  objective: objectiveSchema,
  employees: z.array(solverEmployeeSchema).min(1).max(50),
  rules: z.array(ruleUnion({ id: ruleIdSchema, ...ruleFields })).max(500),
  /** The usual schedule: tells how many hours an absence takes off the contract. */
  reference: weekScheduleSchema,
  /** The schedule to stay close to, when it is no longer the reference. */
  current: weekScheduleSchema.nullable(),
  /** The pharmacy is closed: nobody works, and the hours planned that day come off the contract. */
  closed_days: z.array(daySchema),
  /** One-off needs for more staff: always met. */
  peaks: z
    .array(
      z.strictObject({
        day: daySchema,
        start: halfHourSchema,
        end: halfHourSchema,
        staff: z.int().min(1).max(20),
      }),
    )
    .max(100),
  /** The days of swaps: `off` gives the day away, `on` works instead. */
  trades: z
    .array(z.strictObject({ day: daySchema, off: employeeIdSchema, on: employeeIdSchema }))
    .max(100),
  team_preferences: z.strictObject({
    three_at_opening: z.boolean(),
    peaks: z.boolean(),
    tuesday_meeting: z.boolean(),
    consecutive_rest: z.boolean(),
  }),
});
export type SolveRequest = z.infer<typeof solveRequestSchema>;

export const solveResponseSchema = z.strictObject({
  status: z.enum(["optimal", "feasible", "infeasible", "timeout"]),
  schedule: weekScheduleSchema.nullable(),
  met_preferences: z.array(ruleIdSchema),
  unmet_preferences: z.array(
    z.strictObject({
      rule_id: ruleIdSchema,
      days: z.array(daySchema),
      /** Half-hours over the limit; missed days for must_be_present. */
      amount: z.int(),
      reason: z.enum(["contract_hours", "pharmacist_coverage", "higher_priority_rule", "staffing"]),
      overridden_by: ruleIdSchema.nullable(),
    }),
  ),
  changed_slots: z.int(),
});
export type SolveResponse = z.infer<typeof solveResponseSchema>;

/**
 * Answer of the solver's POST /explain, which takes the same request as /solve: the least that has
 * to give for a schedule to exist. Another choice may work as well.
 */
export const explainResponseSchema = z.strictObject({
  /** `feasible` when a smaller change may do. */
  status: z.enum(["optimal", "feasible", "infeasible", "timeout"]),
  rules: z.array(z.strictObject({ rule_id: ruleIdSchema, days: z.array(daySchema) })),
  /** Hours to work over the contract; negative when under it. */
  hours: z.array(
    z.strictObject({ employee_id: employeeIdSchema, extra_hours: z.number().multipleOf(0.5) }),
  ),
  staff: z.array(
    z.strictObject({
      who: z.enum(["pharmacist", "staff"]),
      day: daySchema,
      start: halfHourSchema,
      end: halfHourSchema,
      missing: z.int().min(1),
    }),
  ),
});
export type Explanation = z.infer<typeof explainResponseSchema>;

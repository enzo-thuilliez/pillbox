import { z } from "zod";
import { daySchema, employeeIdSchema, ruleIdSchema, weekSchema } from "./common";
import { roleSchema } from "./employee";
import { ruleFields, ruleUnion } from "./rule";
import { shiftSchema } from "./schedule";

/**
 * Request and response of the solver's POST /solve. The Python models must match: `npm test`
 * writes these schemas to solver.schema.json, which the solver's own tests compare with Pydantic.
 */

const weekScheduleSchema = z.record(
  employeeIdSchema,
  z.partialRecord(daySchema, z.array(shiftSchema)),
);

/** Someone the solver places: `packer` staff have fixed hours and are left out. */
const solverEmployeeSchema = z.strictObject({
  id: employeeIdSchema,
  role: roleSchema.exclude(["packer"]),
  contract_hours: z.number().min(0).max(60).multipleOf(0.5),
  absent_days: z.array(daySchema),
});

export const solveRequestSchema = z.strictObject({
  week: weekSchema,
  employees: z.array(solverEmployeeSchema).min(1).max(50),
  rules: z.array(ruleUnion({ id: ruleIdSchema, ...ruleFields })).max(500),
  reference: weekScheduleSchema,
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

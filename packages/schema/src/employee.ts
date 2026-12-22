import { z } from "zod";
import { employeeIdSchema } from "./common";

/** `packer` staff work fixed hours and never count towards coverage: the solver ignores them. */
export const roleSchema = z.enum(["pharmacist", "technician", "student", "packer"]);
export type Role = z.infer<typeof roleSchema>;

const contractHoursSchema = z.number().min(0).max(60).multipleOf(0.5);

/** `name` and `notes` never leave the API (ADR-007). */
export const employeeInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  role: roleSchema,
  hours_a: contractHoursSchema,
  hours_b: contractHoursSchema,
  active: z.boolean(),
  notes: z.string().max(500),
});
export type EmployeeInput = z.infer<typeof employeeInputSchema>;

export const employeeSchema = employeeInputSchema.extend({ id: employeeIdSchema });
export type Employee = z.infer<typeof employeeSchema>;

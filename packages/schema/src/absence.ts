import { z } from "zod";
import { type absenceIdSchema, employeeIdSchema } from "./common";

export const absenceTypeSchema = z.enum(["vacation", "sick", "parental", "other"]);

/** Both dates are included. */
export const absenceInputSchema = z
  .strictObject({
    employee_id: employeeIdSchema,
    type: absenceTypeSchema,
    start_date: z.iso.date().describe("First day away"),
    end_date: z.iso.date().describe("Last day away, included"),
  })
  .refine((absence) => absence.start_date <= absence.end_date, {
    path: ["end_date"],
    message: "end_date is before start_date",
  });
export type AbsenceInput = z.infer<typeof absenceInputSchema>;

export type Absence = AbsenceInput & { id: z.infer<typeof absenceIdSchema> };

import { z } from "zod";
import { type absenceIdSchema, employeeIdSchema, halfHourSchema } from "./common";

export const absenceTypeSchema = z.enum(["vacation", "sick", "parental", "other"]);

/** Both dates are included. With times, a single day: the person can work the rest of it. */
export const absenceInputSchema = z
  .strictObject({
    employee_id: employeeIdSchema,
    type: absenceTypeSchema,
    start_date: z.iso.date().describe("First day away"),
    end_date: z.iso.date().describe("Last day away, included"),
    start_time: halfHourSchema.optional().describe("Only when away for part of a single day"),
    end_time: halfHourSchema.optional().describe("Only when away for part of a single day"),
  })
  .refine((absence) => absence.start_date <= absence.end_date, {
    path: ["end_date"],
    message: "end_date is before start_date",
  })
  .refine(({ start_time, end_time }) => !start_time || end_time, {
    path: ["end_time"],
    message: "start_time needs end_time",
  })
  .refine(({ start_time, end_time }) => !end_time || start_time, {
    path: ["start_time"],
    message: "end_time needs start_time",
  })
  .refine(({ start_time, end_time }) => !start_time || !end_time || start_time < end_time, {
    path: ["end_time"],
    message: "end_time must be after start_time",
  })
  .refine((absence) => !absence.start_time || absence.start_date === absence.end_date, {
    path: ["end_date"],
    message: "an absence of a few hours is on a single day",
  });
export type AbsenceInput = z.infer<typeof absenceInputSchema>;

export type Absence = AbsenceInput & { id: z.infer<typeof absenceIdSchema> };

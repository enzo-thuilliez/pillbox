import { z } from "zod";
import { employeeIdSchema, openDateSchema } from "./common";

/** Two employees trade a day: each one works on the day the other gives away. */
export const swapInputSchema = z
  .strictObject({
    employee_id: employeeIdSchema,
    date: openDateSchema.describe("The day employee_id gives away"),
    other_employee_id: employeeIdSchema,
    other_date: openDateSchema.describe("The day other_employee_id gives in return"),
  })
  .refine((swap) => swap.employee_id !== swap.other_employee_id, {
    path: ["other_employee_id"],
    message: "a swap needs two different employees",
  })
  .refine((swap) => swap.date !== swap.other_date, {
    path: ["other_date"],
    message: "a swap needs two different days",
  });
export type SwapInput = z.infer<typeof swapInputSchema>;

/** ID such as `S1`. */
export type Swap = SwapInput & { id: string };

import {
  absenceInputSchema,
  employeeInputSchema,
  peakInputSchema,
  ruleInputSchema,
  swapInputSchema,
} from "@pillbox/schema";
import { defineResource, keyOf } from "./resource";

/** How each table maps to what the API reads and writes. */
export const employees = defineResource({
  table: "employees",
  prefix: "E",
  input: employeeInputSchema,
  toRow: (employee) => ({ ...employee, active: Number(employee.active) }),
  fromRow: ({ id, ...row }) => employeeInputSchema.parse({ ...row, active: row.active === 1 }),
});

export const rules = defineResource({
  table: "rules",
  prefix: "R",
  input: ruleInputSchema,
  toRow: ({ employee_id, active, ...definition }) => ({
    employee_id: keyOf(employee_id),
    active: Number(active),
    definition: JSON.stringify(definition),
  }),
  fromRow: (row) =>
    ruleInputSchema.parse({
      ...JSON.parse(String(row.definition)),
      employee_id: `E${row.employee_id}`,
      active: row.active === 1,
    }),
});

export const absences = defineResource({
  table: "absences",
  prefix: "A",
  input: absenceInputSchema,
  toRow: ({ start_time = null, end_time = null, ...absence }) => ({
    ...absence,
    employee_id: keyOf(absence.employee_id),
    start_time,
    end_time,
  }),
  fromRow: ({ id, start_time, end_time, ...row }) =>
    absenceInputSchema.parse({
      ...row,
      employee_id: `E${row.employee_id}`,
      ...(start_time !== null && { start_time, end_time }),
    }),
});

export const peaks = defineResource({
  table: "peaks",
  prefix: "P",
  input: peakInputSchema,
  toRow: (peak) => peak,
  fromRow: ({ id, ...row }) => peakInputSchema.parse(row),
});

export const swaps = defineResource({
  table: "swaps",
  prefix: "S",
  input: swapInputSchema,
  toRow: (swap) => ({
    ...swap,
    employee_id: keyOf(swap.employee_id),
    other_employee_id: keyOf(swap.other_employee_id),
  }),
  fromRow: ({ id, ...row }) =>
    swapInputSchema.parse({
      ...row,
      employee_id: `E${row.employee_id}`,
      other_employee_id: `E${row.other_employee_id}`,
    }),
});

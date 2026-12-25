import { z } from "zod";

/** Week of the two-week cycle; contract hours differ per week. */
export const weekSchema = z.enum(["A", "B"]);
export type Week = z.infer<typeof weekSchema>;

/** Opening days, in order. */
export const daySchema = z.enum([
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
]);
export type Day = z.infer<typeof daySchema>;

/** Weekday opening hours. The solver knows the exact ones, Saturday included. */
export const OPENING = "08:30";
export const CLOSING = "19:30";
/** A date on which the pharmacy may open. */
export const openDateSchema = z.iso
  .date()
  .refine((date) => new Date(date).getUTCDay() !== 0, "the pharmacy is closed on Sundays");

/** Time of day on the solver's 30-minute grid. */
export const halfHourSchema = z.string().regex(/^([01][0-9]|2[0-3]):[03]0$/);

/** Pseudonymous ID: the only thing about an employee that may leave the API (ADR-007). */
export const employeeIdSchema = z.string().regex(/^E[0-9]+$/);
export const ruleIdSchema = z.string().regex(/^R[0-9]+$/);
export const absenceIdSchema = z.string().regex(/^A[0-9]+$/);

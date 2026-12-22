import { z } from "zod";

/** Week of the two-week cycle; contract hours differ per week. */
export const weekSchema = z.enum(["A", "B"]);
export type Week = z.infer<typeof weekSchema>;

import { z } from "zod";
import { absenceInputSchema } from "./absence";
import { employeeIdSchema, halfHourSchema } from "./common";

/** A date on which more staff than usual is needed. */
export const peakSchema = z
  .strictObject({
    date: z.iso.date(),
    start: halfHourSchema,
    end: halfHourSchema,
    staff: z.int().min(1).max(20).describe("How many people must be present at the same time"),
  })
  .refine((peak) => peak.start < peak.end, {
    path: ["end"],
    message: "a peak must end after it starts",
  });

/** Two employees trade a day: each one works the other's shifts. */
export const swapSchema = z
  .strictObject({
    employee_id: employeeIdSchema,
    date: z.iso.date().describe("The day employee_id gives away"),
    other_employee_id: employeeIdSchema,
    other_date: z.iso.date().describe("The day other_employee_id gives in return"),
  })
  .refine((swap) => swap.employee_id !== swap.other_employee_id, {
    path: ["other_employee_id"],
    message: "a swap needs two different employees",
  });

const absence = z.strictObject({ type: z.literal("absence"), data: absenceInputSchema });
const peak = z.strictObject({ type: z.literal("peak"), data: peakSchema });
const swap = z.strictObject({ type: z.literal("swap"), data: swapSchema });

/** What a request to the copilot becomes (ADR-003). Every field of `data` is required. */
export const eventSchema = z.discriminatedUnion("type", [absence, peak, swap]);
export type Event = z.infer<typeof eventSchema>;
export const eventTypeSchema = z.enum(["absence", "peak", "swap"]);
export type EventType = z.infer<typeof eventTypeSchema>;

const events = {
  absence: {
    schema: absenceInputSchema,
    description: "An employee is away for one or more whole days.",
  },
  peak: {
    schema: peakSchema,
    description: "More staff than usual is needed during a time slot.",
  },
  swap: {
    schema: swapSchema,
    description: "Two employees trade a working day.",
  },
} satisfies Record<EventType, { schema: z.ZodObject; description: string }>;

/**
 * Reads what is known of an event: either all of it, or its valid fields and the ones to ask for,
 * in the order of the schema. An invalid value counts as unknown.
 */
export function readDraft(
  type: EventType,
  input: Record<string, unknown>,
): { event: Event } | { data: Record<string, unknown>; missing: string[] } {
  const fields = Object.entries<z.ZodType>(events[type].schema.shape);
  const data: Record<string, unknown> = {};
  for (const [field, schema] of fields) {
    const result = schema.safeParse(input[field]);
    if (result.success) data[field] = result.data;
  }
  if (fields.every(([field]) => field in data)) {
    const result = eventSchema.safeParse({ type, data });
    if (result.success) return { event: result.data };
    // Valid one by one but not together, e.g. an end before the start: ask again.
    for (const { path } of result.error.issues) delete data[String(path[1])];
  }
  return { data, missing: fields.map(([field]) => field).filter((field) => !(field in data)) };
}

/**
 * One LLM tool per event type. No parameter is marked as required: a model fills a required field
 * with a guess, whereas a field it leaves out becomes a question (see `readDraft`).
 */
export const eventTools = Object.entries(events).map(([name, { schema, description }]) => {
  const { $schema, required, ...parameters } = z.toJSONSchema(schema, {
    // The format says it all; the pattern is 250 characters long.
    override: ({ jsonSchema }) => {
      if (jsonSchema.format === "date") delete jsonSchema.pattern;
    },
  });
  return {
    name: name as EventType,
    description: `${description} Leave out every field the user did not state.`,
    parameters,
  };
});

import { z } from "zod";
import { absenceInputSchema } from "./absence";
import { peakInputSchema } from "./peak";
import { swapInputSchema } from "./swap";

const absence = z.strictObject({ type: z.literal("absence"), data: absenceInputSchema });
const peak = z.strictObject({ type: z.literal("peak"), data: peakInputSchema });
const swap = z.strictObject({ type: z.literal("swap"), data: swapInputSchema });

/** What a request to the copilot becomes (ADR-003). Only the times of an absence are optional. */
export const eventSchema = z.discriminatedUnion("type", [absence, peak, swap]);
export type Event = z.infer<typeof eventSchema>;
export const eventTypeSchema = z.enum(["absence", "peak", "swap"]);
export type EventType = z.infer<typeof eventTypeSchema>;

const events = {
  absence: {
    schema: absenceInputSchema,
    description: "An employee is away for one or more whole days, or for part of a single day.",
  },
  peak: {
    schema: peakInputSchema,
    description: "More staff than usual is needed during a time slot.",
  },
  swap: {
    schema: swapInputSchema,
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
  const missing = new Set<string>();
  for (const [field, schema] of fields) {
    // A model may write null for what it does not know.
    const result = schema.safeParse(input[field] ?? undefined);
    if (!result.success) missing.add(field);
    else if (result.data !== undefined) data[field] = result.data;
  }
  // A few hours away are on a single day: no need to ask for the last one.
  if (type === "absence" && (data.start_time || data.end_time) && data.start_date) {
    if (missing.delete("end_date")) data.end_date = data.start_date;
  }
  if (missing.size === 0) {
    const result = eventSchema.safeParse({ type, data });
    if (result.success) return { event: result.data };
    // Valid one by one but not together, e.g. an end before the start: ask again.
    for (const { path } of result.error.issues) {
      delete data[String(path[1])];
      missing.add(String(path[1]));
    }
  }
  return { data, missing: fields.map(([field]) => field).filter((field) => missing.has(field)) };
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

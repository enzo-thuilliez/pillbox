import { z } from "zod";
import { type Event, eventTypeSchema } from "./event";

/** An event with some fields still unknown. */
export const draftSchema = z.strictObject({
  type: eventTypeSchema,
  data: z.record(z.string(), z.unknown()),
});
export type Draft = z.infer<typeof draftSchema>;

/** One message to the copilot. The API stores nothing: the client sends the draft back. */
export const copilotRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(500),
  draft: draftSchema.optional(),
});
export type CopilotRequest = z.infer<typeof copilotRequestSchema>;

/** Either a complete event, or a question in French with the draft so far, if any. */
export type CopilotReply = { event: Event } | { question: string; draft?: Draft };

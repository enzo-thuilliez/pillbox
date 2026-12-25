import { z } from "zod";
import { CLOSING, halfHourSchema, OPENING, openDateSchema } from "./common";

const isSaturday = (date: string) => new Date(date).getUTCDay() === 6;

/** A date on which more staff than usual is needed. */
export const peakInputSchema = z
  .strictObject({
    date: openDateSchema,
    start: halfHourSchema.refine((time) => time >= OPENING && time < CLOSING, "closed"),
    end: halfHourSchema.refine((time) => time > OPENING && time <= CLOSING, "closed"),
    staff: z.int().min(1).max(20).describe("How many people must be present at the same time"),
  })
  .refine((peak) => peak.start < peak.end, {
    path: ["end"],
    message: "a peak must end after it starts",
  })
  .refine((peak) => !isSaturday(peak.date) || peak.start >= "09:00", {
    path: ["start"],
    message: "the pharmacy opens at 09:00 on Saturdays",
  })
  .refine((peak) => !isSaturday(peak.date) || peak.end <= "18:00", {
    path: ["end"],
    message: "the pharmacy closes at 18:00 on Saturdays",
  });
export type PeakInput = z.infer<typeof peakInputSchema>;

/** ID such as `P1`. */
export type Peak = PeakInput & { id: string };

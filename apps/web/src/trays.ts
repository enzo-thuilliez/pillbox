import { type Day, daySchema, type WeekSchedule } from "@pillbox/schema";
import { formatShift, splitDay } from "./shifts";
import type { Slot } from "./ui/Capsule";

interface Week {
  schedule: WeekSchedule;
  before?: WeekSchedule | undefined;
  closedDays?: Day[] | undefined;
  absentDays?: Record<string, Day[]> | undefined;
}

/** One person's week, drawn as a small pill organiser. */
export function trayOf({ schedule, before, closedDays, absentDays }: Week, id: string) {
  return daySchema.options.map((day): [Slot, Slot] => {
    if (closedDays?.includes(day)) return ["closed", "closed"];
    if (absentDays?.[id]?.includes(day)) return ["away", "away"];
    const now = splitDay(schedule[id]?.[day]);
    const then = before ? splitDay(before[id]?.[day]) : now;
    const slot = (half: 0 | 1): Slot => {
      const [current, previous] = [now[half], then[half]];
      const same = (current && formatShift(current)) === (previous && formatShift(previous));
      return same ? (current ? "full" : "empty") : "changed";
    };
    return [slot(0), slot(1)];
  });
}

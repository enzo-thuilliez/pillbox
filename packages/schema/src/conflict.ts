import { type Day, daySchema, type Week, weekSchema } from "./common";
import type { Employee } from "./employee";
import type { RuleInput } from "./rule";

/**
 * Something the mandatory rules make impossible in an ordinary week, with no absence, no closed
 * day and no extra hours. No conflict does not mean a schedule exists: only the solver can tell.
 */
export type Conflict = { weeks: Week[] } & (
  | { type: "presence"; employee_id: string; rule: RuleInput; days: Day[] }
  /** The rules leave room for fewer hours than the contract. */
  | { type: "hours"; employee_id: string; contract: number; most: number }
  /** The days the rules impose already take more hours than the contract. */
  | { type: "days"; employee_id: string; contract: number; least: number }
  | {
      type: "staff";
      who: "pharmacist" | "staff";
      day: Day;
      start: string;
      end: string;
      available: number;
      needed: number;
    }
);

type Found = Conflict extends infer C ? (C extends Conflict ? Omit<C, "weeks"> : never) : never;

// The same grid and limits as the solver, in half-hours: see calendar.py, rules.py and solver.py.
// conflicts.json, read by the tests of both sides, fails when they differ.
const MIN_SHIFT = 4;
const MAX_SHIFT = 13;
const NOON = 26;
const CLOSING_TIME = 38;
const MEETING = [25, 26];

const range = (start: number, end: number) =>
  Array.from({ length: end - start }, (_, index) => start + index);
const WEEKDAY = range(17, 39);
const SATURDAY = [...range(18, 26), ...range(28, 36)];
const openSlots = (day: Day) => (day === "saturday" ? SATURDAY : WEEKDAY);

const toSlot = (time: string) => Number(time.slice(0, 2)) * 2 + Number(time.slice(3) === "30");
const toTime = (slot: number) =>
  `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`;

const inMoment = (slot: number, moment: "all_day" | "morning" | "afternoon") =>
  moment === "all_day" || (moment === "morning") === slot < NOON;

function blocks(rule: RuleInput, slot: number): boolean {
  switch (rule.type) {
    case "day_off":
      return true;
    case "unavailable":
      return inMoment(slot, rule.moment);
    case "not_after":
      return slot >= toSlot(rule.time);
    case "not_before":
      return slot < toSlot(rule.time);
    default:
      return false;
  }
}

interface Room {
  /** Half-hours that some shift can cover. */
  slots: Set<number>;
  /** Most half-hours that can be worked in the day. */
  most: number;
}

/** What the rules of one person leave of a day: up to two shifts, with a break in between. */
function roomLeft(day: Day, rules: RuleInput[]): Room {
  const limit = Math.min(
    ...rules.map((rule) => (rule.type === "max_daily_hours" ? rule.hours * 2 : Infinity)),
  );
  const slots = new Set<number>();
  if (limit < MIN_SHIFT) return { slots, most: 0 };

  const free = new Set(openSlots(day).filter((slot) => !rules.some((rule) => blocks(rule, slot))));
  const shifts: { start: number; end: number }[] = [];
  for (const start of free) {
    for (let end = start + 1; end - start <= MAX_SHIFT && free.has(end - 1); end++) {
      if (end - start < MIN_SHIFT) continue;
      shifts.push({ start, end });
      for (const slot of range(start, end)) slots.add(slot);
    }
  }
  // On Saturday the closure is the break: the solver asks for no other.
  const gap = day === "saturday" ? 0 : 1;
  const most = Math.max(
    0,
    ...shifts.map((first) => {
      const seconds = shifts.filter((second) => second.start >= first.end + gap);
      const longest = Math.max(0, ...seconds.map(({ start, end }) => end - start));
      return first.end - first.start + longest;
    }),
  );
  return { slots, most: Math.min(most, limit) };
}

function inWeek(week: Week, employees: Employee[], rules: RuleInput[]): Found[] {
  const found: Found[] = [];
  const people = employees.map((employee) => {
    const contract = (week === "A" ? employee.hours_a : employee.hours_b) * 2;
    const own = rules.filter(
      (rule) => rule.employee_id === employee.id && (rule.week === null || rule.week === week),
    );
    const on = (day: Day) => own.filter(({ days }) => days.length === 0 || days.includes(day));
    const room = new Map(daySchema.options.map((day) => [day, roomLeft(day, on(day))]));

    const imposed = new Set<Day>();
    let impossible = false;
    for (const rule of own) {
      if (rule.type !== "must_be_present") continue;
      const wanted = daySchema.options.filter((day) => on(day).includes(rule));
      const days = wanted.filter(
        (day) => ![...(room.get(day)?.slots ?? [])].some((slot) => inMoment(slot, rule.moment)),
      );
      for (const day of wanted) imposed.add(day);
      if (days.length === 0) continue;
      impossible = true;
      found.push({ type: "presence", employee_id: employee.id, rule, days });
    }

    const most = [...room.values()].reduce((total, day) => total + day.most, 0);
    const least = imposed.size * MIN_SHIFT;
    const hours = { employee_id: employee.id, contract: contract / 2 };
    if (most < contract) found.push({ type: "hours", ...hours, most: most / 2 });
    // Days that cannot be worked at all are already reported.
    if (!impossible && least > contract) found.push({ type: "days", ...hours, least: least / 2 });
    return { role: employee.role, works: contract >= MIN_SHIFT, room };
  });

  for (const who of ["pharmacist", "staff"] as const) {
    const team = people.filter(({ role, works }) => works && (who === "staff" || role === who));
    for (const day of daySchema.options) {
      for (const slot of openSlots(day)) {
        const closing = who === "staff" && day !== "saturday" && slot >= CLOSING_TIME;
        if (!closing && day === "tuesday" && MEETING.includes(slot)) continue;
        const needed = who === "pharmacist" ? 1 : closing ? 3 : 2;
        const available = team.filter(({ room }) => room.get(day)?.slots.has(slot)).length;
        // A team too small even without rules is another matter.
        if (available >= needed || team.length < needed) continue;
        const last = found.at(-1);
        const start = toTime(slot);
        if (
          last?.type === "staff" &&
          last.who === who &&
          last.day === day &&
          last.end === start &&
          last.available === available &&
          last.needed === needed
        ) {
          last.end = toTime(slot + 1);
        } else {
          const end = toTime(slot + 1);
          found.push({ type: "staff", who, day, start, end, available, needed });
        }
      }
    }
  }
  return found;
}

/** What the active mandatory rules make impossible, whatever else is planned. */
export function findConflicts(employees: Employee[], rules: RuleInput[]): Conflict[] {
  const placed = employees.filter(({ active, role }) => active && role !== "packer");
  const mandatory = rules.filter(({ active, priority }) => active && priority === "mandatory");
  const byContent = new Map<string, Conflict>();
  for (const week of weekSchema.options) {
    for (const conflict of inWeek(week, placed, mandatory)) {
      const key = JSON.stringify(conflict);
      const same = byContent.get(key);
      if (same) same.weeks.push(week);
      else byContent.set(key, { ...conflict, weeks: [week] });
    }
  }
  return [...byContent.values()];
}

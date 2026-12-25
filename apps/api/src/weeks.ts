import {
  type AbsentHours,
  acceptHoursSchema,
  cutShifts,
  cycleSchema,
  type Day,
  daySchema,
  dayStatusSchema,
  type Employee,
  employeeIdSchema,
  explainResponseSchema,
  holidayOn,
  MAX_WEEK_HOURS,
  mondaySchema,
  type Option,
  objectiveSchema,
  type Role,
  type Shift,
  type SolveRequest,
  solveRequestSchema,
  solveResponseSchema,
  type Week,
  type WeekPlan,
  type WeekSchedule,
} from "@pillbox/schema";
import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AppEnv, Env } from "./env";
import { keyOf } from "./resource";
import { readReference } from "./schedule";
import { validate } from "./validate";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The solver stops after 25 s; the rest is for a free Space waking up. */
const SOLVER_TIMEOUT_MS = 100_000;

const weekParam = validate("param", z.object({ monday: mondaySchema }));
const optionParam = validate(
  "param",
  z.object({ monday: mondaySchema, objective: objectiveSchema }),
);

/** Everything known about a dated week. */
interface WeekState {
  plan: WeekPlan;
  reference: WeekSchedule;
  peaks: SolveRequest["peaks"];
  trades: SolveRequest["trades"];
  employees: (Pick<Employee, "id" | "role"> & { contract_hours: number })[];
}

const dateOf = (monday: string, offset: number) =>
  new Date(Date.parse(monday) + offset * DAY_MS).toISOString().slice(0, 10);

function weekOf(monday: string, weekAMonday: string): Week {
  const weeks = Math.round((Date.parse(monday) - Date.parse(weekAMonday)) / (7 * DAY_MS));
  return weeks % 2 === 0 ? "A" : "B";
}

/** A copy of the schedule where nobody works on these days. */
const withoutDays = (schedule: WeekSchedule, closed: Day[]): WeekSchedule =>
  Object.fromEntries(
    Object.entries(schedule).map(([id, days]) => [
      id,
      Object.fromEntries(Object.entries(days).filter(([day]) => !closed.includes(day as Day))),
    ]),
  );

/** Null until the cycle is set: the week could be A or B. */
async function readWeek(db: D1Database, monday: string): Promise<WeekState | null> {
  const cycle = await db.prepare("SELECT week_a_monday FROM cycle").first<{
    week_a_monday: string;
  }>();
  if (!cycle) return null;
  const week = weekOf(monday, cycle.week_a_monday);
  const dates = daySchema.options.map((day, offset) => [day, dateOf(monday, offset)] as const);

  const [reference, version, staff, absences, peaks, swaps, extra, special] = await Promise.all([
    readReference(db),
    db
      .prepare("SELECT schedule FROM week_versions WHERE monday = ? ORDER BY id DESC LIMIT 1")
      .bind(monday)
      .first<{ schedule: string }>(),
    db
      .prepare("SELECT id, role, hours_a, hours_b FROM employees WHERE active = 1 ORDER BY id")
      .all<{ id: number; role: Role; hours_a: number; hours_b: number }>(),
    db
      .prepare(
        "SELECT employee_id, start_date, end_date, start_time, end_time FROM absences WHERE start_date <= ? AND end_date >= ?",
      )
      .bind(dateOf(monday, daySchema.options.length - 1), monday)
      .all<{
        employee_id: number;
        start_date: string;
        end_date: string;
        start_time: string | null;
        end_time: string | null;
      }>(),
    db
      .prepare("SELECT date, start, end, staff FROM peaks WHERE date BETWEEN ? AND ? ORDER BY id")
      .bind(monday, dateOf(monday, daySchema.options.length - 1))
      .all<{ date: string; start: string; end: string; staff: number }>(),
    db
      .prepare("SELECT employee_id, date, other_employee_id, other_date FROM swaps ORDER BY id")
      .all<{
        employee_id: number;
        date: string;
        other_employee_id: number;
        other_date: string;
      }>(),
    db
      .prepare("SELECT employee_id, hours FROM extra_hours WHERE monday = ?")
      .bind(monday)
      .all<{ employee_id: number; hours: number }>(),
    db
      .prepare("SELECT date, closed FROM special_days WHERE date BETWEEN ? AND ?")
      .bind(monday, dateOf(monday, daySchema.options.length - 1))
      .all<{ date: string; closed: number }>(),
  ]);

  const closedDays = dates
    .filter(([, date]) => {
      const chosen = special.results.find((other) => other.date === date);
      return chosen ? chosen.closed === 1 : holidayOn(date) !== undefined;
    })
    .map(([day]) => day);
  /** The open day a date falls on. A peak or a swap means nothing on a closed one. */
  const openDay = (date: string) =>
    dates.filter(([day, other]) => other === date && !closedDays.includes(day)).map(([day]) => day);

  const absentDays: Record<string, Day[]> = {};
  const absentHours: Record<string, AbsentHours[]> = {};
  // A copy: the reference keeps the hours away, which come off the contract.
  const schedule: WeekSchedule = withoutDays(
    version ? JSON.parse(version.schedule) : reference[week],
    closedDays,
  );
  for (const [day, date] of dates) {
    for (const { employee_id, start_date, end_date, start_time, end_time } of absences.results) {
      if (date < start_date || date > end_date) continue;
      const id = `E${employee_id}`;
      if (start_time && end_time) {
        const hours = { start: start_time, end: end_time };
        absentHours[id] = [...(absentHours[id] ?? []), { day, ...hours }];
        const shifts = schedule[id]?.[day];
        if (shifts) schedule[id] = { ...schedule[id], [day]: cutShifts(shifts, hours) };
        continue;
      }
      absentDays[id] ??= [];
      if (!absentDays[id].includes(day)) absentDays[id].push(day);
    }
  }

  const placed = new Set(staff.results.filter(({ role }) => role !== "packer").map(({ id }) => id));
  const trades = swaps.results
    .filter((swap) => placed.has(swap.employee_id) && placed.has(swap.other_employee_id))
    .flatMap(({ employee_id, date, other_employee_id, other_date }) => [
      { date, off: `E${employee_id}`, on: `E${other_employee_id}` },
      { date: other_date, off: `E${other_employee_id}`, on: `E${employee_id}` },
    ])
    .flatMap(({ date, ...trade }) => openDay(date).map((day) => ({ day, ...trade })));

  return {
    trades,
    plan: {
      monday,
      week,
      schedule,
      closed_days: closedDays,
      absent_days: absentDays,
      absent_hours: absentHours,
      extra_hours: Object.fromEntries(
        extra.results.map(({ employee_id, hours }) => [`E${employee_id}`, hours]),
      ),
      applied: version !== null,
    },
    reference: reference[week],
    peaks: peaks.results.flatMap(({ date, ...peak }) =>
      openDay(date).map((day) => ({ day, ...peak })),
    ),
    employees: staff.results.map(({ id, role, hours_a, hours_b }) => ({
      id: `E${id}`,
      role,
      contract_hours: week === "A" ? hours_a : hours_b,
    })),
  };
}

/** The schedule once the days are traded: whoever takes a day takes its shifts. */
function withTrades({ plan, trades }: WeekState): WeekSchedule {
  const schedule = structuredClone(plan.schedule);
  for (const { day, off, on } of trades) {
    const shifts = schedule[off]?.[day];
    if (!shifts?.length) continue; // already traded
    schedule[on] = { ...schedule[on], [day]: shifts };
    schedule[off] = { ...schedule[off], [day]: [] };
  }
  return schedule;
}

/** What the solver needs, and nothing else: no name, no note, no date (ADR-007). */
async function solveRequest(
  db: D1Database,
  state: WeekState,
  objective: SolveRequest["objective"],
): Promise<SolveRequest> {
  const { plan, reference, employees, peaks, trades } = state;
  const placed = employees.filter(({ role }) => role !== "packer");
  const ids = new Set(placed.map(({ id }) => id));
  const only = (schedule: WeekSchedule) =>
    Object.fromEntries(Object.entries(schedule).filter(([id]) => ids.has(id)));
  const { results: rules } = await db
    .prepare("SELECT id, employee_id, definition FROM rules WHERE active = 1")
    .all<{ id: number; employee_id: number; definition: string }>();

  return solveRequestSchema.parse({
    week: plan.week,
    objective,
    employees: placed.map((employee) => ({
      ...employee,
      absent_days: plan.absent_days[employee.id] ?? [],
      absent_hours: plan.absent_hours[employee.id] ?? [],
      extra_hours: plan.extra_hours[employee.id] ?? 0,
    })),
    rules: rules
      .map((rule) => ({
        ...JSON.parse(rule.definition),
        id: `R${rule.id}`,
        employee_id: `E${rule.employee_id}`,
      }))
      .filter((rule) => ids.has(rule.employee_id)),
    reference: only(reference),
    current: plan.applied || trades.length > 0 ? only(withTrades(state)) : null,
    closed_days: plan.closed_days,
    peaks,
    trades,
    team_preferences: {
      three_at_opening: true,
      peaks: true,
      tuesday_meeting: true,
      consecutive_rest: true,
    },
  });
}

/** Null when the solver fails or does not answer in time. */
async function callSolver<Answer>(
  env: Env,
  path: "/solve" | "/explain",
  request: SolveRequest,
  answer: z.ZodType<Answer>,
): Promise<Answer | null> {
  try {
    const response = await fetch(`${env.SOLVER_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(env.SOLVER_TOKEN && { Authorization: `Bearer ${env.SOLVER_TOKEN}` }),
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(SOLVER_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`solver answered ${response.status}`);
    return answer.parse(await response.json());
  } catch (error) {
    console.error("solver call failed", error instanceof Error ? error.name : "unknown");
    return null;
  }
}

/**
 * Whether nobody away works, nor on a closed day, the days of swaps are traded, and every peak has its staff. Packers
 * do not count as staff.
 */
function stillFits(schedule: WeekSchedule, { plan, employees, peaks, trades }: WeekState): boolean {
  const works = (id: string, day: Day) => Boolean(schedule[id]?.[day]?.length);
  const awayWorks =
    plan.closed_days.some((day) => Object.keys(schedule).some((id) => works(id, day))) ||
    Object.entries(plan.absent_days).some(([id, days]) => days.some((day) => works(id, day))) ||
    Object.entries(plan.absent_hours).some(([id, away]) =>
      away.some(({ day, start, end }) =>
        schedule[id]?.[day]?.some((shift) => shift.start < end && start < shift.end),
      ),
    );
  const traded = trades.every(
    ({ day, off, on }) =>
      !works(off, day) &&
      (works(on, day) ||
        Boolean(plan.absent_days[on]?.includes(day)) ||
        // The rest of the day may be too short for a shift.
        Boolean(plan.absent_hours[on]?.some((away) => away.day === day))),
  );
  const placed = employees.filter(({ role }) => role !== "packer");
  // Headcount only changes when a shift starts or ends: checking those times is enough.
  const staffed = peaks.every(({ day, start, end, staff }) => {
    const shifts = placed.flatMap(({ id }) => schedule[id]?.[day] ?? []);
    // The pharmacy closes at noon on Saturdays, and reopens at 14:00.
    const times = [start, "14:00", ...shifts.map((shift) => shift.end)].filter(
      (time) =>
        time >= start && time < end && !(day === "saturday" && time >= "13:00" && time < "14:00"),
    );
    return times.every(
      (time) => shifts.filter((shift) => shift.start <= time && time < shift.end).length >= staff,
    );
  });
  return !awayWorks && traded && staffed;
}

/** Packers have fixed hours: the solver ignores them, and they stay as planned unless away. */
function withPackers(schedule: WeekSchedule, { plan, employees }: WeekState): WeekSchedule {
  const packers = employees.filter(({ role }) => role === "packer");
  return {
    ...schedule,
    ...Object.fromEntries(
      packers.map(({ id }) => [
        id,
        Object.fromEntries(
          Object.entries(plan.schedule[id] ?? {}).filter(
            ([day]) => !plan.absent_days[id]?.includes(day as Day),
          ),
        ),
      ]),
    ),
  };
}

const lengthOf = ({ start, end }: Shift) =>
  (Date.parse(`1970-01-01T${end}Z`) - Date.parse(`1970-01-01T${start}Z`)) / (60 * 60 * 1000);

/** Hours to work this week: the solver counts them the same way (`slots_to_work`). */
function hoursDue(id: string, { plan, reference, employees }: WeekState): number {
  const contract = employees.find((employee) => employee.id === id)?.contract_hours ?? 0;
  const away = daySchema.options.flatMap((day) => {
    const shifts = reference[id]?.[day] ?? [];
    if (plan.closed_days.includes(day) || plan.absent_days[id]?.includes(day))
      return shifts.map(lengthOf);
    const left = (plan.absent_hours[id] ?? [])
      .filter((hours) => hours.day === day)
      .reduce(cutShifts, shifts);
    return [...shifts.map(lengthOf), ...left.map((shift) => -lengthOf(shift))];
  });
  const planned = contract - away.reduce((total, hours) => total + hours, 0);
  return Math.max(0, planned) + (plan.extra_hours[id] ?? 0);
}

const noCycle = (c: Context) => c.json({ error: "cycle_not_set" }, 409);
const noSolver = (c: Context) => c.json({ error: "solver_unavailable" }, 503);

export const cycle = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await c.env.DB.prepare("SELECT week_a_monday FROM cycle").first()))
  .put("/", validate("json", cycleSchema), async (c) => {
    const { week_a_monday } = c.req.valid("json");
    await c.env.DB.prepare(
      `INSERT INTO cycle (id, week_a_monday) VALUES (1, ?)
       ON CONFLICT (id) DO UPDATE SET week_a_monday = excluded.week_a_monday`,
    )
      .bind(week_a_monday)
      .run();
    return c.json({ week_a_monday });
  });

/** Dated weeks. The reference schedule never changes here. */
export const weeks = new Hono<AppEnv>()
  .get("/:monday", weekParam, async (c) => {
    const state = await readWeek(c.env.DB, c.req.valid("param").monday);
    return state ? c.json(state.plan) : noCycle(c);
  })

  // One objective per call, so that the first option shows without waiting for the others.
  .post("/:monday/options/:objective", optionParam, async (c) => {
    const { monday, objective } = c.req.valid("param");
    const state = await readWeek(c.env.DB, monday);
    if (!state) return noCycle(c);
    const request = await solveRequest(c.env.DB, state, objective);

    const response = await callSolver(c.env, "/solve", request, solveResponseSchema);
    if (!response) return noSolver(c);

    const { met_preferences, ...rest } = response;
    const option: Option = {
      ...rest,
      objective,
      schedule: response.schedule && withPackers(response.schedule, state),
    };
    await c.env.DB.prepare(
      option.schedule
        ? "INSERT OR REPLACE INTO week_options (monday, objective, schedule) VALUES (?, ?, ?)"
        : "DELETE FROM week_options WHERE monday = ? AND objective = ?",
    )
      .bind(monday, objective, ...(option.schedule ? [JSON.stringify(option.schedule)] : []))
      .run();
    return c.json(option);
  })

  // The options were computed for other opening days, so they no longer hold.
  .put(
    "/:monday/days/:day",
    validate("param", z.object({ monday: mondaySchema, day: daySchema })),
    validate("json", dayStatusSchema),
    async (c) => {
      const { monday, day } = c.req.valid("param");
      const { closed } = c.req.valid("json");
      const { DB } = c.env;
      const date = dateOf(monday, daySchema.options.indexOf(day));
      await DB.batch([
        closed === (holidayOn(date) !== undefined)
          ? DB.prepare("DELETE FROM special_days WHERE date = ?").bind(date)
          : DB.prepare("INSERT OR REPLACE INTO special_days (date, closed) VALUES (?, ?)").bind(
              date,
              Number(closed),
            ),
        DB.prepare("DELETE FROM week_options WHERE monday = ?").bind(monday),
      ]);
      return c.body(null, 204);
    },
  )

  // Extra hours: a decision of the user, for this week only. The options no longer hold.
  .post("/:monday/extra-hours", weekParam, validate("json", acceptHoursSchema), async (c) => {
    const { monday } = c.req.valid("param");
    const { DB } = c.env;
    const state = await readWeek(DB, monday);
    if (!state) return noCycle(c);
    const accepted = c.req.valid("json");
    const over = accepted.some(
      ({ employee_id, extra_hours }) =>
        extra_hours > 0 && hoursDue(employee_id, state) + extra_hours > MAX_WEEK_HOURS,
    );
    if (over) return c.json({ error: "weekly_limit" }, 409);
    await DB.batch([
      ...accepted.map(({ employee_id, extra_hours }) =>
        DB.prepare(
          `INSERT INTO extra_hours (monday, employee_id, hours) VALUES (?, ?, ?)
           ON CONFLICT (monday, employee_id) DO UPDATE SET hours = hours + excluded.hours`,
        ).bind(monday, keyOf(employee_id), extra_hours),
      ),
      DB.prepare("DELETE FROM extra_hours WHERE hours = 0"),
      DB.prepare("DELETE FROM week_options WHERE monday = ?").bind(monday),
    ]);
    return c.json((await readWeek(DB, monday))?.plan);
  })
  .delete(
    "/:monday/extra-hours/:employee",
    validate("param", z.object({ monday: mondaySchema, employee: employeeIdSchema })),
    async (c) => {
      const { monday, employee } = c.req.valid("param");
      const { DB } = c.env;
      await DB.batch([
        DB.prepare("DELETE FROM extra_hours WHERE monday = ? AND employee_id = ?").bind(
          monday,
          keyOf(employee),
        ),
        DB.prepare("DELETE FROM week_options WHERE monday = ?").bind(monday),
      ]);
      return c.body(null, 204);
    },
  )

  // Why there is no option: what would have to give. It changes nothing.
  .post("/:monday/explain", weekParam, async (c) => {
    const state = await readWeek(c.env.DB, c.req.valid("param").monday);
    if (!state) return noCycle(c);
    const request = await solveRequest(c.env.DB, state, "fewest_changes");
    const explanation = await callSolver(c.env, "/explain", request, explainResponseSchema);
    return explanation ? c.json(explanation) : noSolver(c);
  })

  // Applies what the solver proposed, not what the client sends: hard constraints hold.
  .post("/:monday/options/:objective/apply", optionParam, async (c) => {
    const { monday, objective } = c.req.valid("param");
    const { DB } = c.env;
    const option = await DB.prepare(
      "SELECT schedule FROM week_options WHERE monday = ? AND objective = ?",
    )
      .bind(monday, objective)
      .first<{ schedule: string }>();
    const state = await readWeek(DB, monday);
    if (!state) return noCycle(c);

    // An absence, a peak or a swap added since then makes the option wrong.
    if (!option || !stillFits(JSON.parse(option.schedule), state))
      return c.json({ error: "option_outdated" }, 409);

    await DB.batch([
      DB.prepare("INSERT INTO week_versions (monday, schedule) VALUES (?, ?)").bind(
        monday,
        option.schedule,
      ),
      DB.prepare("DELETE FROM week_options WHERE monday = ?").bind(monday),
    ]);
    return c.json((await readWeek(DB, monday))?.plan);
  })

  .post("/:monday/undo", weekParam, async (c) => {
    const { monday } = c.req.valid("param");
    const { DB } = c.env;
    await DB.batch([
      DB.prepare(
        "DELETE FROM week_versions WHERE id = (SELECT MAX(id) FROM week_versions WHERE monday = ?)",
      ).bind(monday),
      DB.prepare("DELETE FROM week_options WHERE monday = ?").bind(monday),
    ]);
    const state = await readWeek(DB, monday);
    return state ? c.json(state.plan) : noCycle(c);
  });

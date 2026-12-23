import {
  type Day,
  daySchema,
  dayShiftsSchema,
  employeeIdSchema,
  type Schedule,
  type Week,
  weekSchema,
} from "@pillbox/schema";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "./env";
import { keyOf } from "./resource";
import { validate } from "./validate";

interface ShiftRow {
  employee_id: number;
  week: Week;
  day: Day;
  start_time: string;
  end_time: string;
}

const cellSchema = z.object({ week: weekSchema, employee: employeeIdSchema, day: daySchema });

/** The reference schedule, for both weeks of the cycle. */
export async function readReference(db: D1Database): Promise<Schedule> {
  const { results } = await db
    .prepare("SELECT * FROM shifts ORDER BY employee_id, start_time")
    .all<ShiftRow>();
  const weeks: Schedule = { A: {}, B: {} };
  for (const { employee_id, week, day, start_time, end_time } of results) {
    const id = `E${employee_id}`;
    weeks[week][id] ??= {};
    weeks[week][id][day] ??= [];
    weeks[week][id][day].push({ start: start_time, end: end_time });
  }
  return weeks;
}

/** The reference schedule: read whole, written one employee's day at a time. */
export const schedule = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await readReference(c.env.DB)))
  .put(
    "/:week/:employee/:day",
    validate("param", cellSchema),
    validate("json", dayShiftsSchema),
    async (c) => {
      const { week, employee, day } = c.req.valid("param");
      const shifts = c.req.valid("json");
      const key = keyOf(employee);
      const { DB } = c.env;
      // A batch is a transaction: the day is replaced as a whole or not at all.
      await DB.batch([
        DB.prepare("DELETE FROM shifts WHERE employee_id = ? AND week = ? AND day = ?").bind(
          key,
          week,
          day,
        ),
        ...shifts.map(({ start, end }) =>
          DB.prepare(
            "INSERT INTO shifts (employee_id, week, day, start_time, end_time) VALUES (?, ?, ?, ?, ?)",
          ).bind(key, week, day, start, end),
        ),
      ]);
      return c.json(shifts);
    },
  );

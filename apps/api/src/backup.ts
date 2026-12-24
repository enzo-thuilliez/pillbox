import { type Backup, backupSchema } from "@pillbox/schema";
import { Hono } from "hono";
import type { z } from "zod";
import type { AppEnv } from "./env";
import { keyOf, type Resource, type Row } from "./resource";
import { absences, employees, peaks, rules, swaps } from "./resources";
import { readReference } from "./schedule";
import { validate } from "./validate";

/** D1 takes values up to 2 MB. An applied week is a few kilobytes. */
const WEEKS_PER_INSERT = 200;

async function readTable<Schema extends z.ZodType>(
  db: D1Database,
  { table, prefix, fromRow }: Resource<Schema>,
): Promise<Record<string, z.output<Schema>>> {
  const { results } = await db.prepare(`SELECT * FROM ${table} ORDER BY id`).all<Row>();
  return Object.fromEntries(results.map((row) => [`${prefix}${row.id}`, fromRow(row)]));
}

/** One statement for all the rows: the free plan allows 50 per request. */
function insert(db: D1Database, table: string, rows: object[]): D1PreparedStatement[] {
  const columns = Object.keys(rows[0] ?? {});
  if (columns.length === 0) return [];
  return [
    db
      .prepare(
        `INSERT INTO ${table} (${columns.join(", ")})
         SELECT ${columns.map((column) => `value ->> '${column}'`).join(", ")}
         FROM json_each(?) ORDER BY key`,
      )
      .bind(JSON.stringify(rows)),
  ];
}

/** The IDs stay the same: rules, absences and past weeks refer to them. */
const insertTable = <Schema extends z.ZodType>(
  db: D1Database,
  { table, toRow }: Resource<Schema>,
  items: Record<string, z.output<Schema>>,
) =>
  insert(
    db,
    table,
    Object.entries(items).map(([id, item]) => ({ id: keyOf(id), ...toRow(item) })),
  );

const shiftRows = (schedule: Backup["schedule"]) =>
  Object.entries(schedule).flatMap(([week, people]) =>
    Object.entries(people).flatMap(([id, days]) =>
      Object.entries(days).flatMap(([day, shifts]) =>
        shifts.map(({ start, end }) => ({
          employee_id: keyOf(id),
          week,
          day,
          start_time: start,
          end_time: end,
        })),
      ),
    ),
  );

export const backup = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { DB } = c.env;
    const versions = await DB.prepare(
      "SELECT monday, schedule FROM week_versions ORDER BY id",
    ).all<{
      monday: string;
      schedule: string;
    }>();
    const special = await DB.prepare("SELECT date, closed FROM special_days ORDER BY date").all<{
      date: string;
      closed: number;
    }>();
    const extra = await DB.prepare(
      "SELECT monday, employee_id, hours FROM extra_hours ORDER BY monday, employee_id",
    ).all<{ monday: string; employee_id: number; hours: number }>();
    return c.json({
      version: 1,
      exported_at: new Date().toISOString(),
      employees: await readTable(DB, employees),
      rules: await readTable(DB, rules),
      absences: await readTable(DB, absences),
      peaks: await readTable(DB, peaks),
      swaps: await readTable(DB, swaps),
      schedule: await readReference(DB),
      cycle: await DB.prepare("SELECT week_a_monday FROM cycle").first(),
      special_days: special.results.map(({ date, closed }) => ({ date, closed: closed === 1 })),
      extra_hours: extra.results.map((row) => ({ ...row, employee_id: `E${row.employee_id}` })),
      week_versions: versions.results.map(({ monday, schedule }) => ({
        monday,
        schedule: JSON.parse(schedule),
      })),
    });
  })

  // Replaces everything. A batch is a transaction: a file that does not hold together, such as an
  // absence of someone unknown, changes nothing.
  .put("/", validate("json", backupSchema), async (c) => {
    const { DB } = c.env;
    const file = c.req.valid("json");
    const versions = file.week_versions.map(({ monday, schedule }) => ({
      monday,
      schedule: JSON.stringify(schedule),
    }));
    await DB.batch([
      // The rules, absences, swaps, shifts and extra hours of an employee go with them.
      ...["employees", "peaks", "cycle", "special_days", "week_options", "week_versions"].map(
        (table) => DB.prepare(`DELETE FROM ${table}`),
      ),
      ...insertTable(DB, employees, file.employees),
      ...insertTable(DB, rules, file.rules),
      ...insertTable(DB, absences, file.absences),
      ...insertTable(DB, peaks, file.peaks),
      ...insertTable(DB, swaps, file.swaps),
      ...insert(DB, "shifts", shiftRows(file.schedule)),
      ...insert(
        DB,
        "extra_hours",
        file.extra_hours.map((row) => ({ ...row, employee_id: keyOf(row.employee_id) })),
      ),
      ...insert(
        DB,
        "special_days",
        file.special_days.map(({ date, closed }) => ({ date, closed: Number(closed) })),
      ),
      ...insert(DB, "cycle", file.cycle ? [{ id: 1, ...file.cycle }] : []),
      ...Array.from({ length: Math.ceil(versions.length / WEEKS_PER_INSERT) }, (_, index) =>
        versions.slice(index * WEEKS_PER_INSERT, (index + 1) * WEEKS_PER_INSERT),
      ).flatMap((rows) => insert(DB, "week_versions", rows)),
    ]);
    return c.body(null, 204);
  });

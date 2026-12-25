import { env } from "cloudflare:workers";
import { type Backup, backupSchema } from "@pillbox/schema";
import { beforeEach, expect, test } from "vitest";
import seed from "../seed.sql";
import app from "../src/index";

const call = (method: string, body?: unknown) =>
  app.request(
    "/api/backup",
    {
      method,
      ...(body !== undefined && {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
    },
    { ...env, AUTH: "none" },
  );
/** Without the time of the export, which always differs. */
async function download() {
  const { exported_at, ...content } = await (await call("GET")).json<Backup>();
  return content;
}

beforeEach(async () => {
  const statements = seed.split(/;\s*\n/).filter((sql) => sql.trim());
  await env.DB.batch(statements.map((sql) => env.DB.prepare(sql)));
  const week = JSON.stringify({ E1: { monday: [{ start: "09:00", end: "12:00" }] } });
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO absences (employee_id, type, start_date, end_date) VALUES (2, 'sick', '2026-03-09', '2026-03-10')",
    ),
    env.DB.prepare(
      "INSERT INTO absences (employee_id, type, start_date, end_date, start_time, end_time) VALUES (1, 'other', '2026-03-09', '2026-03-09', '14:00', '16:00')",
    ),
    env.DB.prepare(
      "INSERT INTO swaps (employee_id, date, other_employee_id, other_date) VALUES (1, '2026-03-09', 2, '2026-03-12')",
    ),
    env.DB.prepare(
      "INSERT INTO peaks (date, start, end, staff) VALUES ('2026-03-09', '16:00', '19:00', 5)",
    ),
    env.DB.prepare(
      "INSERT INTO extra_hours (monday, employee_id, hours) VALUES ('2026-03-09', 2, 3.5)",
    ),
    env.DB.prepare("INSERT INTO special_days (date, closed) VALUES ('2026-03-10', 1)"),
    env.DB.prepare("INSERT INTO cycle (id, week_a_monday) VALUES (1, '2026-03-02')"),
    env.DB.prepare("INSERT INTO week_versions (monday, schedule) VALUES ('2026-03-09', '{}')"),
    env.DB.prepare("INSERT INTO week_versions (monday, schedule) VALUES ('2026-03-09', ?)").bind(
      week,
    ),
  ]);
});

test("a backup brings everything back, with the same IDs", async () => {
  const file = await (await call("GET")).json();
  expect(backupSchema.parse(file)).toEqual(file);
  const before = await download();
  for (const part of Object.values(before)) expect(part).toBeTruthy();
  expect(Object.keys(before.absences)).toHaveLength(2);
  expect(before.week_versions).toHaveLength(2);

  await env.DB.exec("DELETE FROM employees; DELETE FROM peaks; DELETE FROM week_versions");
  await env.DB.exec("UPDATE cycle SET week_a_monday = '2026-03-09'");
  expect(await download()).not.toEqual(before);

  expect((await call("PUT", file)).status).toBe(204);
  expect(await download()).toEqual(before);
  // Restoring over existing data replaces it.
  expect((await call("PUT", file)).status).toBe(204);
  expect(await download()).toEqual(before);
});

test("an empty backup is valid", async () => {
  const empty = {
    version: 1,
    exported_at: "2026-03-09T08:00:00Z",
    ...{ employees: {}, rules: {}, absences: {}, peaks: {}, swaps: {} },
    schedule: { A: {}, B: {} },
    cycle: null,
    week_versions: [],
  };
  expect((await call("PUT", empty)).status).toBe(204);
  expect(await download()).toMatchObject({ employees: {}, cycle: null });
});

test("a file that is not valid changes nothing", async () => {
  const file = await (await call("GET")).json<Backup>();
  const before = await download();
  const { E1, ...others } = file.employees;
  for (const wrong of [
    {},
    { ...file, version: 2 },
    { ...file, employees: { ...file.employees, E1: { ...E1, role: "boss" } } },
    { ...file, employees: others }, // E1 still has shifts and an absence
  ]) {
    expect((await call("PUT", wrong)).status).toBe(400);
    expect(await download()).toEqual(before);
  }
});

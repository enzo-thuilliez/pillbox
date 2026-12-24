import { env } from "cloudflare:workers";
import type { Absence, Employee, Rule, Schedule } from "@pillbox/schema";
import { expect, test } from "vitest";
import app from "../src/index";

const sam = {
  name: "Sam",
  role: "technician",
  hours_a: 35,
  hours_b: 31.5,
  active: true,
  notes: "",
};

function call(method: string, path: string, body?: unknown) {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { "Content-Type": "application/json" };
  }
  return app.request(`/api${path}`, init, { ...env, AUTH: "none" });
}

async function create<T>(path: string, body: unknown): Promise<T> {
  const response = await call("POST", path, body);
  expect(response.status).toBe(201);
  return response.json();
}

async function list<T>(path: string): Promise<T[]> {
  return (await call("GET", path)).json();
}

test("GET /api/health needs no token", async () => {
  const response = await app.request("/api/health", {}, env);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("an employee can be created, listed, replaced and deleted", async () => {
  const created = await create<Employee>("/employees", sam);
  expect(created).toEqual({ id: expect.stringMatching(/^E\d+$/), ...sam });
  expect(await list("/employees")).toContainEqual(created);

  const inactive = { ...sam, active: false, notes: "back in May" };
  const replaced = await call("PUT", `/employees/${created.id}`, inactive);
  expect(await replaced.json()).toEqual({ id: created.id, ...inactive });

  expect((await call("DELETE", `/employees/${created.id}`)).status).toBe(204);
  expect((await call("DELETE", `/employees/${created.id}`)).status).toBe(404);
  expect((await call("PUT", `/employees/${created.id}`, sam)).status).toBe(404);
});

test("rules and absences round-trip, and go away with their employee", async () => {
  const { id: employee_id } = await create<Employee>("/employees", sam);
  const rule = {
    employee_id,
    type: "not_after",
    time: "18:00",
    priority: "high",
    days: ["friday"],
    week: "A",
    active: true,
  };
  const absence = {
    employee_id,
    type: "sick",
    start_date: "2026-03-02",
    end_date: "2026-03-05",
  };
  expect(await create<Rule>("/rules", rule)).toMatchObject(rule);
  expect(await create<Absence>("/absences", absence)).toMatchObject(absence);
  expect(await list("/rules")).toHaveLength(1);

  await call("DELETE", `/employees/${employee_id}`);
  expect(await list("/rules")).toEqual([]);
  expect(await list("/absences")).toEqual([]);
});

test("the ID of a deleted employee is not reused", async () => {
  const first = await create<Employee>("/employees", sam);
  await call("DELETE", `/employees/${first.id}`);
  const second = await create<Employee>("/employees", sam);
  expect(second.id).not.toBe(first.id);
});

test("invalid input is refused", async () => {
  const missingName = await call("POST", "/employees", { ...sam, name: " " });
  expect(missingName.status).toBe(400);
  expect(await missingName.json()).toMatchObject({
    error: "invalid",
    issues: [{ path: ["name"] }],
  });

  const unknown = await call("POST", "/absences", {
    employee_id: "E9999",
    type: "sick",
    start_date: "2026-03-02",
    end_date: "2026-03-05",
  });
  expect(unknown.status).toBe(400);
  expect(await unknown.json()).toEqual({ error: "unknown_employee" });
});

test("a day of the schedule is replaced as a whole", async () => {
  const { id } = await create<Employee>("/employees", sam);
  const full = [
    { start: "08:30", end: "12:30" },
    { start: "14:00", end: "18:00" },
  ];
  expect((await call("PUT", `/schedule/A/${id}/monday`, full)).status).toBe(200);
  const read = async () => (await call("GET", "/schedule")).json<Schedule>();
  expect((await read()).A[id]).toEqual({ monday: full });
  expect((await read()).B[id]).toBeUndefined();

  await call("PUT", `/schedule/A/${id}/monday`, full.slice(1));
  expect((await read()).A[id]).toEqual({ monday: full.slice(1) });
  await call("PUT", `/schedule/A/${id}/monday`, []);
  expect((await read()).A[id]).toBeUndefined();
});

test("an invalid day of the schedule is refused", async () => {
  const shift = { start: "08:30", end: "12:30" };
  const status = async (path: string, body: unknown) => (await call("PUT", path, body)).status;
  expect(await status("/schedule/C/E1/monday", [shift])).toBe(400);
  expect(await status("/schedule/A/E1/sunday", [shift])).toBe(400);
  expect(await status("/schedule/A/E1/monday", [shift, shift])).toBe(400);
  expect(await status("/schedule/A/E9999/monday", [shift])).toBe(400);
});

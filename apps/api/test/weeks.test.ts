import { env } from "cloudflare:workers";
import type { Employee, Option, SolveRequest, WeekPlan } from "@pillbox/schema";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import app from "../src/index";

const MONDAY = "2026-03-09"; // week B: one week after the week A below
const MORNING = [{ start: "08:30", end: "12:30" }];
const EVENING = [{ start: "15:00", end: "19:00" }];

const solver = vi.fn<typeof fetch>();
let sam: string;
let packer: string;

const call = (method: string, path: string, body?: unknown) =>
  app.request(
    `/api${path}`,
    {
      method,
      ...(body !== undefined && {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
    },
    { ...env, AUTH: "none", SOLVER_URL: "http://solver.test" },
  );
const week = async (): Promise<WeekPlan> => (await call("GET", `/weeks/${MONDAY}`)).json();
const options = `/weeks/${MONDAY}/options`;

const solverAnswers = (answer: object) =>
  solver.mockResolvedValueOnce(
    Response.json({
      status: "optimal",
      schedule: null,
      met_preferences: [],
      unmet_preferences: [],
      changed_slots: 0,
      ...answer,
    }),
  );
const sentToSolver = (): SolveRequest => JSON.parse(String(solver.mock.lastCall?.[1]?.body));

async function hire(name: string, role: string): Promise<string> {
  const employee = { name, role, hours_a: 30, hours_b: 20, active: true, notes: "secret note" };
  return (await (await call("POST", "/employees", employee)).json<Employee>()).id;
}

beforeEach(async () => {
  for (const table of [
    "employees",
    "peaks",
    "cycle",
    "special_days",
    "week_options",
    "week_versions",
  ]) {
    await env.DB.exec(`DELETE FROM ${table}`);
  }
  vi.stubGlobal("fetch", solver);
  sam = await hire("Sam", "technician");
  packer = await hire("Lou", "packer");
  await call("PUT", "/cycle", { week_a_monday: "2026-03-02" });
  for (const id of [sam, packer]) {
    for (const day of ["monday", "tuesday"]) {
      await call("PUT", `/schedule/B/${id}/${day}`, MORNING);
    }
    await call("POST", "/absences", {
      employee_id: id,
      type: "sick",
      start_date: "2026-03-05",
      end_date: MONDAY,
    });
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  solver.mockReset();
});

test("a dated week follows the cycle, in both directions", async () => {
  const letter = async (monday: string) =>
    (await (await call("GET", `/weeks/${monday}`)).json<WeekPlan>()).week;
  expect(await letter("2026-03-02")).toBe("A");
  expect(await letter("2026-02-23")).toBe("B");
  expect(await letter("2026-02-16")).toBe("A");
  expect(await letter("2026-03-30")).toBe("A"); // after the change to summer time
  expect((await call("GET", "/weeks/2026-03-03")).status).toBe(400);

  await env.DB.exec("DELETE FROM cycle");
  expect((await call("GET", `/weeks/${MONDAY}`)).status).toBe(409);
});

test("a week starts from the reference and lists the days away", async () => {
  expect(await week()).toEqual({
    monday: MONDAY,
    week: "B",
    schedule: {
      [sam]: { monday: MORNING, tuesday: MORNING },
      [packer]: { monday: MORNING, tuesday: MORNING },
    },
    absent_days: { [sam]: ["monday"], [packer]: ["monday"] },
    absent_hours: {},
    closed_days: [],
    extra_hours: {},
    applied: false,
  });
});

test("the solver gets the problem without names, notes, packers or their rules", async () => {
  const rule = { type: "day_off", priority: "low", days: ["friday"], week: null, active: true };
  await call("POST", "/rules", { ...rule, employee_id: sam });
  await call("POST", "/rules", { ...rule, employee_id: packer });
  await call("POST", "/rules", { ...rule, employee_id: sam, active: false });
  solverAnswers({ status: "infeasible" });
  const response = await call("POST", `${options}/even_days`);
  expect(await response.json()).toMatchObject({ status: "infeasible", schedule: null });

  expect(solver.mock.lastCall?.[0]).toBe("http://solver.test/solve");
  expect(sentToSolver()).toMatchObject({
    week: "B",
    objective: "even_days",
    employees: [{ id: sam, contract_hours: 20, absent_days: ["monday"] }],
    rules: [{ employee_id: sam, type: "day_off" }],
    reference: { [sam]: { monday: MORNING, tuesday: MORNING } },
    current: null,
  });
  expect(sentToSolver().rules).toHaveLength(1);
  expect(JSON.stringify(solver.mock.calls)).not.toMatch(/Sam|Lou|secret|2026/);
});

test("an option is applied to its week only, then undone", async () => {
  const before = await week();
  const reference = await (await call("GET", "/schedule")).json();
  solverAnswers({ schedule: { [sam]: { tuesday: EVENING } }, changed_slots: 16 });
  const option = await (await call("POST", `${options}/fewest_changes`)).json<Option>();
  // The packer keeps their fixed hours, except on the day away.
  const schedule = { [sam]: { tuesday: EVENING }, [packer]: { tuesday: MORNING } };
  expect(option).toMatchObject({ objective: "fewest_changes", changed_slots: 16, schedule });
  expect(await week()).toEqual(before);

  const applied = await call("POST", `${options}/fewest_changes/apply`);
  expect(await applied.json()).toEqual({ ...before, schedule, applied: true });
  expect(await (await call("GET", "/schedule")).json()).toEqual(reference);

  // A second solve stays close to what was applied, and still counts hours from the reference.
  solverAnswers({ status: "timeout" });
  await call("POST", `${options}/fewest_changes`);
  expect(sentToSolver()).toMatchObject({
    reference: { [sam]: { monday: MORNING, tuesday: MORNING } },
    current: { [sam]: { tuesday: EVENING } },
  });

  expect(await (await call("POST", `/weeks/${MONDAY}/undo`)).json()).toEqual(before);
});

test("only a current proposal of the solver can be applied", async () => {
  expect((await call("POST", `${options}/even_days/apply`)).status).toBe(409);

  solverAnswers({ schedule: { [sam]: { tuesday: EVENING } } });
  await call("POST", `${options}/even_days`);
  await call("POST", "/absences", {
    employee_id: sam,
    type: "sick",
    start_date: "2026-03-10",
    end_date: "2026-03-10",
  });
  const response = await call("POST", `${options}/even_days/apply`);
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: "option_outdated" });
});

test("a solver failure is reported", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  solver.mockResolvedValueOnce(new Response(null, { status: 500 }));
  expect((await call("POST", `${options}/even_days`)).status).toBe(503);
  solver.mockRejectedValueOnce(new TypeError("unreachable"));
  expect((await call("POST", `${options}/even_days`)).status).toBe(503);
});

test("the solver explains a week without a schedule, from the same anonymous problem", async () => {
  const explanation = {
    status: "optimal",
    rules: [],
    hours: [{ employee_id: sam, extra_hours: 2 }],
    staff: [],
  };
  solver.mockResolvedValueOnce(Response.json(explanation));
  const response = await call("POST", `/weeks/${MONDAY}/explain`);
  expect(await response.json()).toEqual(explanation);
  expect(solver.mock.lastCall?.[0]).toBe("http://solver.test/explain");
  expect(sentToSolver().employees).toHaveLength(1);
  expect(JSON.stringify(solver.mock.calls)).not.toMatch(/Sam|Lou|secret|2026/);

  solver.mockResolvedValueOnce(new Response(null, { status: 500 }));
  expect((await call("POST", `/weeks/${MONDAY}/explain`)).status).toBe(503);
});

test("a peak of the week reaches the solver, and outdates options that miss it", async () => {
  const peak = { date: "2026-03-10", start: "15:00", end: "18:00", staff: 1 };
  expect((await call("POST", "/peaks", { ...peak, date: "2026-03-15" })).status).toBe(400); // Sunday
  const saturday = { ...peak, date: "2026-03-14", end: "19:00" };
  expect((await call("POST", "/peaks", saturday)).status).toBe(400); // closes at 18:00

  solverAnswers({ schedule: { [sam]: { tuesday: MORNING } } });
  await call("POST", `${options}/even_days`);
  expect(sentToSolver().peaks).toEqual([]);
  await call("POST", "/peaks", peak);
  await call("POST", "/peaks", { ...peak, date: "2026-03-17" }); // another week
  expect((await call("POST", `${options}/even_days/apply`)).status).toBe(409);

  // Someone leaves before the peak ends.
  solverAnswers({ schedule: { [sam]: { tuesday: [{ start: "15:00", end: "17:00" }] } } });
  await call("POST", `${options}/even_days`);
  const { date: _date, ...sent } = peak;
  expect(sentToSolver().peaks).toEqual([{ day: "tuesday", ...sent }]);
  expect((await call("POST", `${options}/even_days/apply`)).status).toBe(409);

  solverAnswers({ schedule: { [sam]: { tuesday: EVENING } } });
  await call("POST", `${options}/even_days`);
  expect((await call("POST", `${options}/even_days/apply`)).status).toBe(200);
});

test("a swap reaches the solver as traded days, once", async () => {
  const lou = await hire("Lou Martin", "technician");
  await call("PUT", `/schedule/B/${lou}/wednesday`, EVENING);
  const swap = {
    employee_id: sam,
    date: "2026-03-10",
    other_employee_id: lou,
    other_date: "2026-03-11",
  };
  const refused = await call("POST", "/swaps", { ...swap, other_employee_id: packer });
  expect(refused.status).toBe(409);
  expect(await refused.json()).toEqual({ error: "fixed_hours" });

  solverAnswers({ schedule: { [sam]: { tuesday: MORNING }, [lou]: { wednesday: EVENING } } });
  await call("POST", `${options}/even_days`);
  expect((await call("POST", "/swaps", swap)).status).toBe(201);
  expect((await call("POST", `${options}/even_days/apply`)).status).toBe(409);

  const traded = { [sam]: { wednesday: EVENING }, [lou]: { tuesday: MORNING } };
  solverAnswers({ schedule: traded });
  await call("POST", `${options}/even_days`);
  const trades = [
    { day: "tuesday", off: sam, on: lou },
    { day: "wednesday", off: lou, on: sam },
  ];
  expect(sentToSolver()).toMatchObject({
    trades,
    current: {
      [sam]: { tuesday: [], wednesday: EVENING },
      [lou]: { tuesday: MORNING, wednesday: [] },
    },
  });
  expect((await call("POST", `${options}/even_days/apply`)).status).toBe(200);

  // Solving again does not trade the days back.
  solverAnswers({ status: "timeout" });
  await call("POST", `${options}/even_days`);
  expect(sentToSolver()).toMatchObject({ trades, current: traded });
});

test("the solver's token goes with the request once it is set", async () => {
  solverAnswers({ status: "timeout" });
  const settings = { ...env, AUTH: "none", SOLVER_URL: "http://solver.test", SOLVER_TOKEN: "tok" };
  await app.request(`/api${options}/even_days`, { method: "POST" }, settings);
  const headers = new Headers(solver.mock.lastCall?.[1]?.headers);
  expect(headers.get("Authorization")).toBe("Bearer tok");
});

test("a few hours away leave the rest of the day", async () => {
  const tuesday = { start_date: "2026-03-10", end_date: "2026-03-10" };
  for (const employee_id of [sam, packer]) {
    const absence = { employee_id, type: "other", ...tuesday };
    const hours = { start_time: "08:30", end_time: "10:00" };
    const created = await call("POST", "/absences", { ...absence, ...hours });
    expect(await created.json()).toMatchObject(hours);
  }
  const rest = [{ start: "10:00", end: "12:30" }];
  const plan = await week();
  expect(plan.schedule).toMatchObject({ [sam]: { tuesday: rest }, [packer]: { tuesday: rest } });
  const away = [{ day: "tuesday", start: "08:30", end: "10:00" }];
  expect(plan.absent_hours).toEqual({ [sam]: away, [packer]: away });

  // An option computed without the hours away no longer fits.
  solverAnswers({ schedule: { [sam]: { tuesday: MORNING } } });
  await call("POST", `${options}/fewest_changes`);
  expect(sentToSolver()).toMatchObject({
    employees: [{ id: sam, absent_hours: away }],
    reference: { [sam]: { tuesday: MORNING } }, // whole: these hours come off the contract
  });
  expect((await call("POST", `${options}/fewest_changes/apply`)).status).toBe(409);

  solverAnswers({ schedule: { [sam]: { tuesday: rest } } });
  await call("POST", `${options}/fewest_changes`);
  expect((await call("POST", `${options}/fewest_changes/apply`)).status).toBe(200);
  expect((await week()).schedule).toMatchObject({ [packer]: { tuesday: rest } });
});

test("accepted hours hold for one week, add up, and stop at the legal limit", async () => {
  const path = `/weeks/${MONDAY}/extra-hours`;
  const accept = (extra_hours: number) => call("POST", path, [{ employee_id: sam, extra_hours }]);
  solverAnswers({ schedule: { [sam]: { tuesday: MORNING } } });
  await call("POST", `${options}/fewest_changes`);
  expect(sentToSolver().employees[0]?.extra_hours).toBe(0);

  expect((await accept(2)).status).toBe(200);
  // The option was computed for fewer hours.
  expect((await call("POST", `${options}/fewest_changes/apply`)).status).toBe(409);
  expect(await (await accept(1.5)).json()).toMatchObject({ extra_hours: { [sam]: 3.5 } });
  solverAnswers({});
  await call("POST", `${options}/fewest_changes`);
  expect(sentToSolver().employees[0]?.extra_hours).toBe(3.5);
  const other = await (await call("GET", "/weeks/2026-03-23")).json<WeekPlan>();
  expect(other.extra_hours).toEqual({});

  // 20 hours, minus the 4 of the Monday away, plus 3.5: 28.5 more would make 48.
  expect((await accept(29)).status).toBe(409);
  expect((await accept(28.5)).status).toBe(200);
  expect((await accept(0.25)).status).toBe(400);
  expect((await call("POST", path, [{ employee_id: "E999", extra_hours: 1 }])).status).toBe(400);

  expect((await call("DELETE", `${path}/${sam}`)).status).toBe(204);
  expect((await week()).extra_hours).toEqual({});
});

test("nobody works on a public holiday, unless the user opens it", async () => {
  const christmas = "/weeks/2026-12-21"; // week A
  const plan = async () => (await call("GET", christmas)).json<WeekPlan>();
  const open = (day: string, closed: boolean) =>
    call("PUT", `${christmas}/days/${day}`, { closed });
  for (const day of ["thursday", "friday"]) {
    for (const id of [sam, packer]) await call("PUT", `/schedule/A/${id}/${day}`, MORNING);
  }
  await call("POST", "/peaks", { date: "2026-12-25", start: "15:00", end: "18:00", staff: 1 });
  expect(await plan()).toMatchObject({ closed_days: ["friday"] });
  expect((await plan()).schedule).toEqual({
    [sam]: { thursday: MORNING },
    [packer]: { thursday: MORNING },
  });

  solverAnswers({ schedule: { [sam]: { thursday: MORNING } } });
  const option = await (await call("POST", `${christmas}/options/fewest_changes`)).json<Option>();
  expect(option.schedule?.[packer]).toEqual({ thursday: MORNING });
  // The hours of the closed day stay in the reference: the solver takes them off the contract.
  expect(sentToSolver()).toMatchObject({
    closed_days: ["friday"],
    peaks: [],
    reference: { [sam]: { friday: MORNING } },
  });

  expect((await open("friday", false)).status).toBe(204);
  expect((await plan()).closed_days).toEqual([]);
  expect((await plan()).schedule[sam]?.friday).toEqual(MORNING);
  // The option leaves the open day without anyone.
  expect((await call("POST", `${christmas}/options/fewest_changes/apply`)).status).toBe(409);

  await open("friday", true);
  await open("thursday", true);
  expect((await plan()).closed_days).toEqual(["thursday", "friday"]);
  await open("thursday", false);
  // Back to the calendar: nothing is stored.
  const stored = await env.DB.prepare("SELECT date FROM special_days").all();
  expect(stored.results).toEqual([]);
  expect((await open("sunday", true)).status).toBe(400);
});

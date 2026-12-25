import {
  absenceInputSchema,
  employeeInputSchema,
  peakInputSchema,
  ruleInputSchema,
} from "@pillbox/schema";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { requireAccess } from "./auth";
import { copilot } from "./copilot";
import type { AppEnv } from "./env";
import { keyOf, resourceRoutes } from "./resource";
import { schedule } from "./schedule";
import { swaps } from "./swaps";
import { cycle, weeks } from "./weeks";

const employees = resourceRoutes({
  table: "employees",
  prefix: "E",
  input: employeeInputSchema,
  toRow: (employee) => ({ ...employee, active: Number(employee.active) }),
  fromRow: ({ id, ...row }) => employeeInputSchema.parse({ ...row, active: row.active === 1 }),
});

const rules = resourceRoutes({
  table: "rules",
  prefix: "R",
  input: ruleInputSchema,
  toRow: ({ employee_id, active, ...definition }) => ({
    employee_id: keyOf(employee_id),
    active: Number(active),
    definition: JSON.stringify(definition),
  }),
  fromRow: (row) =>
    ruleInputSchema.parse({
      ...JSON.parse(String(row.definition)),
      employee_id: `E${row.employee_id}`,
      active: row.active === 1,
    }),
});

const absences = resourceRoutes({
  table: "absences",
  prefix: "A",
  input: absenceInputSchema,
  toRow: ({ start_time = null, end_time = null, ...absence }) => ({
    ...absence,
    employee_id: keyOf(absence.employee_id),
    start_time,
    end_time,
  }),
  fromRow: ({ id, start_time, end_time, ...row }) =>
    absenceInputSchema.parse({
      ...row,
      employee_id: `E${row.employee_id}`,
      ...(start_time !== null && { start_time, end_time }),
    }),
});

const peaks = resourceRoutes({
  table: "peaks",
  prefix: "P",
  input: peakInputSchema,
  toRow: (peak) => peak,
  fromRow: ({ id, ...row }) => peakInputSchema.parse(row),
});

const app = new Hono<AppEnv>()
  .basePath("/api")
  .get("/health", (c) => c.json({ status: "ok" }))
  .use(requireAccess)
  .route("/employees", employees)
  .route("/rules", rules)
  .route("/absences", absences)
  .route("/peaks", peaks)
  .route("/swaps", swaps)
  .route("/schedule", schedule)
  .route("/copilot", copilot)
  .route("/cycle", cycle)
  .route("/weeks", weeks);

app.notFound((c) => c.json({ error: "not_found" }, 404));

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ error: error.status === 401 ? "unauthorized" : "bad_request" }, error.status);
  }
  if (error.message.includes("FOREIGN KEY constraint failed")) {
    return c.json({ error: "unknown_employee" }, 400);
  }
  // Only the kind of error: a message could quote a name or a note (ADR-007).
  console.error("unhandled error", error.name);
  return c.json({ error: "internal" }, 500);
});

export default app;

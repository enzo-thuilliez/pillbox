import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { requireAccess } from "./auth";
import { backup } from "./backup";
import { copilot } from "./copilot";
import type { AppEnv } from "./env";
import { resourceRoutes } from "./resource";
import { absences, employees, peaks, rules } from "./resources";
import { schedule } from "./schedule";
import { solver } from "./solver";
import { swaps } from "./swaps";
import { cycle, weeks } from "./weeks";

const app = new Hono<AppEnv>()
  .basePath("/api")
  .get("/health", (c) => c.json({ status: "ok" }))
  .use(requireAccess)
  .route("/employees", resourceRoutes(employees))
  .route("/rules", resourceRoutes(rules))
  .route("/absences", resourceRoutes(absences))
  .route("/peaks", resourceRoutes(peaks))
  .route("/swaps", swaps)
  .route("/schedule", schedule)
  .route("/copilot", copilot)
  .route("/backup", backup)
  .route("/cycle", cycle)
  .route("/solver", solver)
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

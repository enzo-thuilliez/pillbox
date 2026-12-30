import { Hono } from "hono";
import type { AppEnv } from "./env";

/** Enough for a service that is awake. One that sleeps wakes up on the request itself. */
const HEALTH_TIMEOUT_MS = 5000;

/** Whether the solver is ready. Asking also wakes it up: its free host falls asleep when unused. */
export const solver = new Hono<AppEnv>().get("/", async (c) => {
  const ready = await fetch(`${c.env.SOLVER_URL}/health`, {
    signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    ...(c.env.SOLVER_TOKEN && { headers: { Authorization: `Bearer ${c.env.SOLVER_TOKEN}` } }),
  })
    // The host may answer with a page of its own while it starts the service.
    .then((response) => (response.ok ? response.json<{ status?: string }>() : {}))
    .then((answer) => "status" in answer && answer.status === "ok")
    .catch(() => false);
  return c.json({ ready });
});

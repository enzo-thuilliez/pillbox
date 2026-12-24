import { swapInputSchema } from "@pillbox/schema";
import { Hono } from "hono";
import type { AppEnv } from "./env";
import { keyOf, resourceRoutes } from "./resource";
import { swaps as swapResource } from "./resources";

export const swaps = new Hono<AppEnv>()
  // The solver does not place packers: a swap with one would change nothing.
  .use(async (c, next) => {
    if (c.req.method !== "POST" && c.req.method !== "PUT") return next();
    const swap = swapInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!swap.success) return next(); // refused below, with the reasons
    const packer = await c.env.DB.prepare(
      "SELECT id FROM employees WHERE id IN (?, ?) AND role = 'packer'",
    )
      .bind(keyOf(swap.data.employee_id), keyOf(swap.data.other_employee_id))
      .first();
    return packer ? c.json({ error: "fixed_hours" }, 409) : next();
  })
  .route("/", resourceRoutes(swapResource));

import { type CopilotReply, copilotRequestSchema } from "@pillbox/schema";
import { Hono } from "hono";
import type { AppEnv } from "./env";
import { understand } from "./understand";
import { validate } from "./validate";

/** What the user asks for, as an event or a question. It changes nothing in D1. */
export const copilot = new Hono<AppEnv>().post(
  "/",
  validate("json", copilotRequestSchema),
  async (c) => {
    const { results } = await c.env.DB.prepare("SELECT id, name, active FROM employees").all<{
      id: number;
      name: string;
      active: number;
    }>();
    const employees = results.map(({ id, name, active }) => ({
      id: `E${id}`,
      name,
      active: active === 1,
    }));
    try {
      const reply = await understand(
        c.env.AI,
        employees,
        c.req.valid("json"),
        new Date(),
        c.env.AI_GATEWAY,
      );
      return c.json<CopilotReply>(reply);
    } catch (error) {
      console.error("LLM call failed", error instanceof Error ? error.name : "unknown");
      return c.json({ error: "llm_unavailable" }, 503);
    }
  },
);

import { env } from "cloudflare:workers";
import type { Employee } from "@pillbox/schema";
import { expect, test } from "vitest";
import { resetDemo } from "../src/demo";
import app from "../src/index";

const get = async (path: string) =>
  (await app.request(`/api${path}`, {}, { ...env, AUTH: "none" })).json();
const names = async () => ((await get("/employees")) as Employee[]).map(({ name }) => name);

test("the reset erases what visitors did, on the demo only", async () => {
  await env.DB.exec("DELETE FROM employees");
  await env.DB.exec(
    "INSERT INTO employees (name, role, hours_a, hours_b, active, notes) VALUES ('Visitor', 'student', 8, 8, 1, '')",
  );
  await resetDemo({ DB: env.DB });
  expect(await names()).toEqual(["Visitor"]);

  // Twice: a reset must also work on a demo that is already filled.
  await resetDemo({ DB: env.DB, DEMO: "true" });
  await resetDemo({ DB: env.DB, DEMO: "true" });
  expect(await names()).toHaveLength(9);
  expect(await names()).not.toContain("Visitor");
  expect(await get("/weeks/2026-12-21")).toMatchObject({ week: "A", applied: false });
});

import { expect, test } from "vitest";
import worker from "../src/index";

test("GET /api/health answers ok", async () => {
  const response = worker.fetch(new Request("https://api.test/api/health"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("an unknown route is a 404", () => {
  expect(worker.fetch(new Request("https://api.test/nope")).status).toBe(404);
});

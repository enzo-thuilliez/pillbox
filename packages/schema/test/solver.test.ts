import { expect, test } from "vitest";
import { z } from "zod";
import { solveRequestSchema, solveResponseSchema } from "../src/index";

// After an intended change: npm test -w @pillbox/schema -- -u
test("solver.schema.json is up to date", async () => {
  const schemas = {
    request: z.toJSONSchema(solveRequestSchema),
    response: z.toJSONSchema(solveResponseSchema),
  };
  await expect(`${JSON.stringify(schemas, null, 2)}\n`).toMatchFileSnapshot(
    "../solver.schema.json",
  );
});

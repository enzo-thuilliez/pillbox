import { expect, test } from "vitest";
import { weekSchema } from "../src/index";

test("a week is A or B", () => {
  expect(weekSchema.parse("A")).toBe("A");
  expect(weekSchema.safeParse("C").success).toBe(false);
});

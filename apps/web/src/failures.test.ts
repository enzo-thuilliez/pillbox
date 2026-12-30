import { afterEach, expect, test, vi } from "vitest";
import { getEmployees } from "./api";
import { failureDetail } from "./failures";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const detailWhen = async (answer: () => Promise<Response>) => {
  vi.stubGlobal("fetch", answer);
  return failureDetail(await getEmployees().catch((cause) => cause));
};

test("each kind of failure says what to do", async () => {
  const refuse = (error: string, status: number) => async () =>
    Response.json({ error }, { status });
  expect(await detailWhen(refuse("weekly_limit", 409))).toMatch(/48 h/);
  expect(await detailWhen(refuse("unauthorized", 401))).toMatch(/Rechargez la page/);
  expect(await detailWhen(refuse("not_known_here", 418))).toMatch(/Réessayez/);
  expect(await detailWhen(() => Promise.reject(new TypeError()))).toMatch(/serveur ne répond pas/);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  expect(await detailWhen(() => Promise.reject(new TypeError()))).toMatch(/Internet/);
});

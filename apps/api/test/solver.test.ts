import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import app from "../src/index";

afterEach(() => vi.unstubAllGlobals());

async function ask(answer: () => Promise<Response>) {
  const fetched = vi.fn<typeof fetch>(answer);
  vi.stubGlobal("fetch", fetched);
  const response = await app.request(
    "/api/solver",
    {},
    { ...env, AUTH: "none", SOLVER_URL: "http://solver.test", SOLVER_TOKEN: "token" },
  );
  expect(response.status).toBe(200);
  expect(String(fetched.mock.lastCall?.[0])).toBe("http://solver.test/health");
  return response.json();
}

test("says whether the solver is ready", async () => {
  expect(await ask(async () => Response.json({ status: "ok" }))).toEqual({ ready: true });
  // What a sleeping host may answer: an error, a page of its own, or nothing.
  expect(await ask(async () => new Response(null, { status: 503 }))).toEqual({ ready: false });
  expect(await ask(async () => new Response("<h1>Starting</h1>"))).toEqual({ ready: false });
  expect(await ask(() => Promise.reject(new Error("timeout")))).toEqual({ ready: false });
});

import { expect, test, vi } from "vitest";
import { onRequest } from "../functions/api/[[path]]";

test("requests go to the API as they are, and nowhere from a preview", async () => {
  const request = new Request("https://web.test/api/employees", {
    headers: { "Cf-Access-Jwt-Assertion": "token" },
  });
  const API = { fetch: vi.fn<typeof fetch>(async () => Response.json([])) };
  expect((await onRequest({ request, env: { API } })).status).toBe(200);
  expect(API.fetch).toHaveBeenCalledWith(request);

  expect((await onRequest({ request, env: {} })).status).toBe(503);
});

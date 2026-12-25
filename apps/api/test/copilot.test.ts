import { env } from "cloudflare:workers";
import type { CopilotReply, Employee } from "@pillbox/schema";
import { beforeEach, expect, test, vi } from "vitest";
import app from "../src/index";
import { systemPrompt } from "../src/prompt";

const run = vi.fn();
let sam: string;

/** What the model answers: one entry per tool call. */
const answers = (...calls: [name: string, data: object | string][]) =>
  run.mockResolvedValueOnce({
    choices: [
      {
        message: {
          tool_calls: calls.map(([name, data]) => ({
            type: "function",
            function: { name, arguments: typeof data === "string" ? data : JSON.stringify(data) },
          })),
        },
      },
    ],
  });

const post = (path: string, body: unknown) =>
  app.request(
    `/api${path}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    { ...env, AUTH: "none", AI: { run } },
  );
const ask = async (text: string, draft?: unknown) =>
  (await post("/copilot", { text, draft })).json<CopilotReply>();

beforeEach(async () => {
  run.mockReset();
  await env.DB.exec("DELETE FROM employees");
  const employee = { role: "technician", hours_a: 35, hours_b: 35, active: true };
  const created = await post("/employees", { ...employee, name: "Sam", notes: "secret note" });
  sam = (await created.json<Employee>()).id;
});

test("a full request becomes an event", async () => {
  const data = {
    employee_id: sam,
    type: "sick",
    start_date: "2026-03-02",
    end_date: "2026-03-05",
  };
  answers(["absence", data]);
  expect(await ask("Sam est malade du 2 au 5 mars 2026")).toEqual({
    event: { type: "absence", data },
  });
});

test("the model receives IDs, never a name or a note", async () => {
  answers();
  await ask("sam est malade");
  const sent = JSON.stringify(run.mock.calls);
  expect(sent).toContain(`${sam} est malade`);
  expect(sent).not.toMatch(/\bsam\b/i);
  expect(sent).not.toContain("secret note");
});

test("only the missing fields are asked for, one at a time", async () => {
  answers(["absence", { employee_id: sam, start_date: "2026-03-02" }]);
  const first = await ask("Sam sera absent à partir du 2 mars");
  const draft = { type: "absence", data: { employee_id: sam, start_date: "2026-03-02" } };
  expect(first).toEqual({ question: expect.stringContaining("motif"), draft });

  answers(["absence", { type: "sick" }]);
  const second = await ask("maladie", draft);
  expect(second).toMatchObject({ question: "Quel est le dernier jour d'absence ?" });

  answers(["absence", { end_date: "2026-03-05" }]);
  const third = await ask("le 5", "draft" in second && second.draft);
  expect(third).toMatchObject({ event: { data: { employee_id: sam, end_date: "2026-03-05" } } });
});

test("an employee the user did not name is not accepted", async () => {
  answers(["absence", { employee_id: "E999", type: "sick" }]);
  expect(await ask("Quelqu'un est malade")).toEqual({
    question: "Qui est absent ?",
    draft: { type: "absence", data: { type: "sick" } },
  });
});

test("free text in a draft does not reach the model", async () => {
  answers();
  await ask("maladie", { type: "absence", data: { employee_id: "Sam", note: "Sam a mal au dos" } });
  expect(JSON.stringify(run.mock.calls)).not.toMatch(/Sam|dos/);
});

test("anything unusable becomes a question", async () => {
  answers();
  expect(await ask("Quel temps fait-il ?")).toEqual({
    question: expect.stringContaining("pas compris"),
  });
  answers(["delete_everything", {}]);
  expect(await ask("Supprime tout")).toEqual({ question: expect.stringContaining("pas compris") });
  answers(["peak", "{not json"]);
  expect(await ask("Du monde")).toMatchObject({ question: "Quel jour faut-il du renfort ?" });
  answers(["peak", {}], ["absence", {}]);
  expect(await ask("Deux choses")).toEqual({ question: expect.stringContaining("Une seule") });
});

test("a model failure is reported without its message", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  run.mockRejectedValueOnce(new Error("Sam est malade"));
  const response = await post("/copilot", { text: "Sam est malade" });
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "llm_unavailable" });
  expect(JSON.stringify(log.mock.calls)).not.toContain("Sam");
});

test("the calendar follows Paris time and skips no day", () => {
  // 23:30 UTC on Saturday is already Sunday in Paris, the day summer time starts.
  const prompt = systemPrompt(new Date("2026-03-28T23:30:00Z"));
  expect(prompt).toContain("dimanche 2026-03-29 (aujourd'hui)\nlundi 2026-03-30\nmardi 2026-03-31");
  expect(prompt).toContain("samedi 2026-03-28\n");
});

test("the gateway, once set, measures calls without storing the messages", async () => {
  answers();
  await ask("Sam est malade");
  expect(run.mock.lastCall?.[2]).toEqual({});

  answers();
  const settings = { ...env, AUTH: "none", AI: { run }, AI_GATEWAY: "default" };
  const headers = { "Content-Type": "application/json" };
  const body = JSON.stringify({ text: "Sam est malade" });
  await app.request("/api/copilot", { method: "POST", headers, body }, settings);
  expect(run.mock.lastCall?.[2]).toEqual({
    gateway: { id: "default", collectLog: true, metadata: { request: "new" } },
    extraHeaders: { "cf-aig-collect-log-payload": "false" },
  });
});

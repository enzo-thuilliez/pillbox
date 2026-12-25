import { afterEach, expect, test, vi } from "vitest";
import { CASES, type Expected } from "../src/cases";
import { evaluate, report, scoreOf } from "../src/score";
import { workersAi } from "../src/workers-ai";

/** The tool calls that lead to an answer. */
function callsFor(expected: Expected): { type: string; data: object }[] {
  if ("event" in expected) return [expected.event];
  if ("draft" in expected) return [expected.draft];
  const call = { type: "absence", data: {} };
  return expected.question === "one_at_a_time" ? [call, call] : [];
}

const completion = (calls: { type: string; data: object }[]) => ({
  choices: [
    {
      message: {
        tool_calls: calls.map(({ type, data }) => ({
          type: "function",
          function: { name: type, arguments: JSON.stringify(data) },
        })),
      },
    },
  ],
});

/** A model that always gives the same calls, or the right ones for the nth case. */
const model = (answer: (index: number) => object) => {
  let index = 0;
  return { run: async () => answer(index++) } as unknown as Ai;
};
const cases = Object.values(CASES).flat();

afterEach(() => vi.unstubAllGlobals());

test("every case can be answered right: names, dates and fields are valid", async () => {
  const results = await evaluate(
    model((index) => completion(callsFor(cases[index]?.accept[0] as Expected))),
    1,
  );
  expect(results.filter(({ right }) => !right)).toEqual([]);
  expect(scoreOf(results)).toBe(1);
});

test("a wrong complete event is told apart from a needless question", async () => {
  const data = {
    employee_id: "E1",
    type: "sick",
    start_date: "2026-03-10",
    end_date: "2026-03-10",
  };
  const [wrong] = await evaluate(model(() => completion([{ type: "absence", data }])));
  expect(wrong).toMatchObject({ right: false, misleading: true });

  const silent = await evaluate(model(() => completion([])));
  expect(silent.some(({ misleading }) => misleading)).toBe(false);
  // Only the messages with nothing to extract are right.
  expect(silent.filter(({ right }) => right).map(({ category }) => category)).toEqual([
    "nothing to extract",
    "nothing to extract",
    "nothing to extract",
  ]);
  expect(report(silent)).toContain("| peaks | 0/5 | 0 |");
});

test("Workers AI is called over REST, and an error stops the run", async () => {
  const fetched = vi.fn<typeof fetch>(async () => Response.json({ result: completion([]) }));
  vi.stubGlobal("fetch", fetched);
  await evaluate(workersAi("account", "token"));
  expect(fetched).toHaveBeenCalledTimes(cases.length);
  const [url, init] = fetched.mock.calls[0] ?? [];
  expect(url).toMatch(/\/accounts\/account\/ai\/run\/@cf\//);
  expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token");
  expect(String(init?.body)).toContain("mercredi 2026-03-04 (aujourd'hui)");

  fetched.mockResolvedValue(new Response(null, { status: 429 }));
  await expect(evaluate(workersAi("account", "token"))).rejects.toThrow("429");
});

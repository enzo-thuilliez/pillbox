import { isDeepStrictEqual } from "node:util";
import type { CopilotReply } from "@pillbox/schema";
import { NOT_UNDERSTOOD, ONE_AT_A_TIME, understand } from "../../apps/api/src/understand";
import { CASES, type Case, type Expected, NOW, TEAM } from "./cases";

export interface Result {
  category: string;
  text: string;
  /** Exactly one of the accepted answers. */
  right: boolean;
  /**
   * Wrong in the way that costs most: a complete event the user may confirm without noticing,
   * where a question would only have cost one more message.
   */
  misleading: boolean;
  expected: Expected;
  actual: Expected | { question: string };
}

const QUESTIONS: Record<string, "not_understood" | "one_at_a_time"> = {
  [NOT_UNDERSTOOD]: "not_understood",
  [ONE_AT_A_TIME]: "one_at_a_time",
};

function simplify(reply: CopilotReply): Result["actual"] {
  if ("event" in reply) return reply;
  const question = QUESTIONS[reply.question];
  if (question) return { question };
  return reply.draft ? { draft: reply.draft } : { question: reply.question };
}

async function check(ai: Ai, category: string, { text, draft, accept }: Case): Promise<Result> {
  const actual = simplify(await understand(ai, TEAM, { text, ...(draft && { draft }) }, NOW));
  const right = accept.some((expected) => isDeepStrictEqual(actual, expected));
  return {
    category,
    text,
    right,
    misleading: !right && "event" in actual,
    expected: accept[0],
    actual,
  };
}

/** Runs every case through the copilot's own code, a few at a time. */
export async function evaluate(ai: Ai, parallel = 4): Promise<Result[]> {
  const cases = Object.entries(CASES).flatMap(([category, list]) =>
    list.map((item) => [category, item] as const),
  );
  const results: Result[] = [];
  for (let index = 0; index < cases.length; index += parallel) {
    const batch = cases.slice(index, index + parallel);
    results.push(
      ...(await Promise.all(batch.map(([category, item]) => check(ai, category, item)))),
    );
  }
  return results;
}

export const scoreOf = (results: Result[]) =>
  results.filter(({ right }) => right).length / results.length;

/** Markdown, for the terminal and for the summary of the CI run. */
export function report(results: Result[]): string {
  const row = (name: string, list: Result[]) => {
    const right = list.filter((result) => result.right).length;
    const misleading = list.filter((result) => result.misleading).length;
    return `| ${name} | ${right}/${list.length} | ${misleading} |`;
  };
  const wrong = results.filter(({ right }) => !right);
  return [
    "## Copilot evals",
    "",
    "| Category | Right | Wrong but complete |",
    "| --- | --- | --- |",
    ...Object.keys(CASES).map((name) =>
      row(
        name,
        results.filter(({ category }) => category === name),
      ),
    ),
    row("**Total**", results),
    ...wrong.flatMap(({ text, expected, actual }) => [
      "",
      `**${text}**`,
      `- expected: \`${JSON.stringify(expected)}\``,
      `- got: \`${JSON.stringify(actual)}\``,
    ]),
    "",
  ].join("\n");
}

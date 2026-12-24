import { appendFileSync } from "node:fs";
import { evaluate, report, scoreOf } from "./score";
import { workersAi } from "./workers-ai";

/** To set from the first real runs: no score has been measured yet. */
const MINIMUM = 0.8;

const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, GITHUB_STEP_SUMMARY } = process.env;
if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN) {
  console.error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (Workers AI permission).");
  process.exit(1);
}

const results = await evaluate(workersAi(CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN));
const text = report(results);
console.log(text);
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, text);
if (scoreOf(results) < MINIMUM) {
  console.error(`Below the minimum of ${MINIMUM * 100}% right answers.`);
  process.exit(1);
}

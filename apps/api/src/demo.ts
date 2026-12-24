import demo from "../demo.sql";
import seed from "../seed.sql";
import type { Env } from "./env";

/** Puts the invented team back. Does nothing outside the demo: it erases everything. */
export async function resetDemo({ DB, DEMO }: Pick<Env, "DB" | "DEMO">): Promise<void> {
  if (DEMO !== "true") return;
  const statements = `${seed}\n${demo}`.split(/;\s*\n/).filter((sql) => sql.trim());
  await DB.batch(statements.map((sql) => DB.prepare(sql)));
}

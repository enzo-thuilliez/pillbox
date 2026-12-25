export interface Env {
  DB: D1Database;
  AI: Ai;
  /** AI Gateway that measures the copilot, by its ID. Empty: Workers AI is called directly. */
  AI_GATEWAY?: string;
  /** Where the solver listens, without a trailing slash. */
  SOLVER_URL: string;
  /** Shared with the solver, which is on a public address. Not needed locally. */
  SOLVER_TOKEN?: string;
  /** "true" on the public demo only: every night, its database is erased and seeded. */
  DEMO?: string;
  AUTH: string;
  /** e.g. `example.cloudflareaccess.com` */
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
}

export type AppEnv = { Bindings: Env };

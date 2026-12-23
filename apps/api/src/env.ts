export interface Env {
  DB: D1Database;
  AI: Ai;
  /** Where the solver listens, without a trailing slash. */
  SOLVER_URL: string;
  AUTH: string;
  /** e.g. `example.cloudflareaccess.com` */
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
}

export type AppEnv = { Bindings: Env };

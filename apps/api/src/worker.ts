import { resetDemo } from "./demo";
import type { Env } from "./env";
import app from "./index";

/** What Cloudflare runs: requests, and the nightly reset of the demo. */
export default {
  fetch: app.fetch,
  scheduled: (_event, env) => resetDemo(env),
} satisfies ExportedHandler<Env>;

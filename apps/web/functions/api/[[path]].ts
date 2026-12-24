interface Context {
  request: Request;
  env: { API: { fetch: typeof fetch } };
}

/**
 * Hands /api requests over to the API Worker, which has no public address (ADR-014). The demo and
 * the previews of pull requests get the demo's API, never staff data (ADR-015).
 */
export const onRequest = ({ request, env }: Context) => env.API.fetch(request);

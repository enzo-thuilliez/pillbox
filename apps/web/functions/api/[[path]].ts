interface Context {
  request: Request;
  env: { API?: { fetch: typeof fetch } };
}

/**
 * Hands /api requests over to the API Worker, which has no public address (ADR-014). Previews of
 * pull requests have no API: unreviewed code must not reach staff data.
 */
export const onRequest = ({ request, env }: Context) =>
  env.API ? env.API.fetch(request) : Response.json({ error: "no_api" }, { status: 503 });

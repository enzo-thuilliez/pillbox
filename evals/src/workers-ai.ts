/** Workers AI over REST, with the one method of the Worker binding that the copilot uses. */
export function workersAi(accountId: string, token: string): Ai {
  const run = async (model: string, input: unknown) => {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!response.ok) throw new Error(`Workers AI answered ${response.status}`);
    return ((await response.json()) as { result: unknown }).result;
  };
  return { run } as unknown as Ai;
}

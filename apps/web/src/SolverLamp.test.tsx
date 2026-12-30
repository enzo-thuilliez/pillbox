import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SolverLamp } from "./SolverLamp";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("opening the app wakes the solver up and follows it until it is ready", async () => {
  vi.useFakeTimers();
  let ready = false;
  const server = vi.fn<typeof fetch>(async () => Response.json({ ready }));
  vi.stubGlobal("fetch", server);
  render(<SolverLamp />);
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(screen.getByRole("status").textContent).toBe("Calcul en réveil…");
  ready = true;
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(screen.getByRole("status").textContent).toBe("Calcul prêt");
  const calls = server.mock.calls.length;
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(server).toHaveBeenCalledTimes(calls);
});

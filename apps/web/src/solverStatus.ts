import { useSyncExternalStore } from "react";
import { getSolver } from "./api";

/** `waking`: it does not answer yet. `silent`: it still does not after a few minutes. */
export type SolverStatus = "unknown" | "waking" | "ready" | "silent";

const RETRY_MS = 5000;
const PATIENCE_MS = 4 * 60_000;

let status: SolverStatus = "unknown";
let checking: Promise<void> | undefined;
const listeners = new Set<() => void>();

function set(next: SolverStatus) {
  status = next;
  for (const notify of listeners) notify();
}

async function check() {
  const start = Date.now();
  while (Date.now() - start < PATIENCE_MS) {
    const { ready } = await getSolver().catch(() => ({ ready: false }));
    if (ready) return set("ready");
    set("waking");
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
  set("silent");
}

/** Wakes the solver up, and follows it until it answers. Several calls make one check. */
export function wakeSolver(): Promise<void> {
  checking ??= check().finally(() => {
    checking = undefined;
  });
  return checking;
}

export const useSolverStatus = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => status,
  );

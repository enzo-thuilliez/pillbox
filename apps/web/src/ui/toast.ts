export interface Toast {
  id: number;
  tone: "done" | "info" | "failure";
  title: string;
  /** What to do about it, or what comes next. */
  detail?: string | undefined;
  action?: { label: string; run: () => void } | undefined;
}

type Content = Omit<Toast, "id" | "tone">;

let toasts: readonly Toast[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

function set(next: readonly Toast[]) {
  toasts = next;
  for (const notify of listeners) notify();
}

function add(tone: Toast["tone"], content: Content | string) {
  const toast = typeof content === "string" ? { title: content } : content;
  // The same failure twice in a row is one failure: only the latest stays.
  const others = toasts.filter((other) => other.tone !== tone || other.title !== toast.title);
  set([...others.slice(-3), { ...toast, tone, id: ++lastId }]);
}

/** Messages that come and go in a corner of the screen, whatever the screen. */
export const toast = {
  done: (content: Content | string) => add("done", content),
  info: (content: Content | string) => add("info", content),
  /** Stays until the user dismisses it. */
  failure: (content: Content | string) => add("failure", content),
};

export const dismiss = (id: number) => set(toasts.filter((other) => other.id !== id));
export const dismissFailures = () => set(toasts.filter(({ tone }) => tone !== "failure"));
export const dismissAll = () => set([]);

export const getToasts = () => toasts;
export function onToasts(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

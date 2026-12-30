import { useSyncExternalStore } from "react";

const query = typeof matchMedia === "function" ? matchMedia("(width < 52rem)") : undefined;

/** Whether the screen is too narrow for a whole week side by side. */
export const useNarrow = () =>
  useSyncExternalStore(
    (notify) => {
      query?.addEventListener("change", notify);
      return () => query?.removeEventListener("change", notify);
    },
    () => query?.matches ?? false,
  );

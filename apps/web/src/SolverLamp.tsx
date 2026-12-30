import { useEffect } from "react";
import { useSolverStatus, wakeSolver } from "./solverStatus";
import { Icon } from "./ui/Icon";

const TEXTS = {
  waking: "Calcul en réveil…",
  ready: "Calcul prêt",
  silent: "Calcul indisponible",
};

/** Whether proposals can be computed now. Mounting it wakes the solver up. */
export function SolverLamp() {
  const status = useSolverStatus();
  useEffect(() => {
    wakeSolver();
  }, []);
  return (
    <span className={`lamp ${status}`} role="status">
      {status !== "unknown" && (
        <>
          <i aria-hidden="true" />
          {TEXTS[status]}
        </>
      )}
      {status === "silent" && (
        <button
          type="button"
          className="quiet icon-only"
          aria-label="Réveiller le calcul"
          onClick={wakeSolver}
        >
          <Icon name="retry" size={18} />
        </button>
      )}
    </span>
  );
}

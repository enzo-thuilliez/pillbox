import type { Objective, Option, WeekPlan } from "@pillbox/schema";
import { OBJECTIVE_LABELS } from "./labels";
import { countChanges } from "./shifts";

export type OptionState = Option | "loading" | "failed";

interface Props {
  objective: Objective;
  option: OptionState;
  plan: WeekPlan;
  selected: boolean;
  busy: boolean;
  onSelect: () => void;
  onApply: () => void;
}

const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

function summary(option: OptionState, plan: WeekPlan): string {
  if (option === "loading") return "Calcul en cours…";
  if (option === "failed") return "Le service de calcul ne répond pas. Réessayez dans une minute.";
  if (!option.schedule) {
    return option.status === "infeasible"
      ? "Aucun planning possible avec ces absences et ces règles."
      : "Aucun planning trouvé dans le temps imparti.";
  }
  const { days, people } = countChanges(plan.schedule, option.schedule, plan.absent_days);
  const changes =
    days === 0
      ? "Aucun changement"
      : `${plural(days, "journée modifiée", "journées modifiées")} pour ${plural(people, "personne", "personnes")}`;
  const unmet = option.unmet_preferences.length;
  return unmet === 0
    ? `${changes}.`
    : `${changes}. ${plural(unmet, "préférence non respectée", "préférences non respectées")}.`;
}

export function OptionCard(props: Props) {
  const { objective, option, plan, selected, busy, onSelect, onApply } = props;
  const label = OBJECTIVE_LABELS[objective];
  const available = typeof option === "object" && option.schedule !== null;
  return (
    <article className={selected ? "panel option selected" : "panel option"}>
      <h2>{label}</h2>
      <p role="status">{summary(option, plan)}</p>
      {available && (
        <div className="row">
          <button type="button" aria-pressed={selected} onClick={onSelect}>
            {selected ? "Affiché" : "Voir"}
            <span className="visually-hidden"> : {label}</span>
          </button>
          {selected && (
            // Waits for the other options: applying clears them all.
            <button type="button" className="primary" disabled={busy} onClick={onApply}>
              Appliquer
            </button>
          )}
        </div>
      )}
    </article>
  );
}

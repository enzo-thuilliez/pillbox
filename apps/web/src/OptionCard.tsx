import {
  type Objective,
  type Option,
  prioritySchema,
  type Rule,
  type WeekPlan,
} from "@pillbox/schema";
import { OBJECTIVE_LABELS, PRIORITY_LABELS } from "./labels";
import { describeRule, listDays } from "./rules";
import { countChanges } from "./shifts";

export type OptionState = Option | "loading" | "failed";

interface Props {
  objective: Objective;
  option: OptionState;
  plan: WeekPlan;
  /** The rules the option was computed with. */
  rules: Rule[];
  nameOf: (id: string) => string | undefined;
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

type Unmet = Option["unmet_preferences"][number];

/** The solver's reason is its best guess, not a proof. */
function likelyReason({ reason, overridden_by }: Unmet, rules: Rule[]): string {
  switch (reason) {
    case "contract_hours":
      return "Sans doute pour atteindre les heures du contrat.";
    case "pharmacist_coverage":
      return "Sans doute pour qu'il y ait toujours un·e pharmacien·ne.";
    case "higher_priority_rule": {
      const winner = rules.find(({ id }) => id === overridden_by);
      const quote = winner ? ` : «\u00a0${describeRule(winner)}\u00a0»` : "";
      return `Sans doute à cause d'une règle plus importante${quote}.`;
    }
    case "staffing":
      return "Sans doute pour avoir assez de monde ou éviter d'autres changements.";
  }
}

/** The preferences an option breaks, the most important first. */
function UnmetPreferences({
  unmet,
  rules,
  nameOf,
}: { unmet: Unmet[] } & Pick<Props, "rules" | "nameOf">) {
  const rank = (rule: Rule) => prioritySchema.options.indexOf(rule.priority);
  const items = unmet
    .flatMap((item) => {
      const rule = rules.find(({ id }) => id === item.rule_id);
      return rule ? [{ item, rule }] : [];
    })
    .sort((a, b) => rank(a.rule) - rank(b.rule));
  if (items.length === 0) return null;
  return (
    <ul className="reasons" aria-label="Préférences non respectées">
      {items.map(({ item, rule }) => (
        <li key={rule.id}>
          {`${nameOf(rule.employee_id)}, ${listDays(item.days)} : «\u00a0${describeRule(rule)}\u00a0»`}
          <span className="badge">{PRIORITY_LABELS[rule.priority]}</span>
          <span className="why">{likelyReason(item, rules)}</span>
        </li>
      ))}
    </ul>
  );
}

export function OptionCard(props: Props) {
  const { objective, option, plan, rules, nameOf, selected, busy, onSelect, onApply } = props;
  const label = OBJECTIVE_LABELS[objective];
  const available = typeof option === "object" && option.schedule !== null;
  return (
    <article className={selected ? "panel option selected" : "panel option"}>
      <h2>{label}</h2>
      <p role="status">{summary(option, plan)}</p>
      {available && (
        <UnmetPreferences unmet={option.unmet_preferences} rules={rules} nameOf={nameOf} />
      )}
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

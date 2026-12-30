import type { Explanation, Rule } from "@pillbox/schema";
import { describeRule, listDays } from "./rules";
import { formatHours, formatTime } from "./shifts";
import { Cross } from "./ui/Cross";
import { Icon, type IconName } from "./ui/Icon";

interface Props {
  explanation: Explanation;
  rules: Rule[];
  nameOf: (id: string) => string | undefined;
  busy: boolean;
  onAcceptHours: () => void;
}

/** "4 h de plus" */
export const formatExtra = (hours: number) =>
  `${formatHours(Math.abs(hours))} de ${hours > 0 ? "plus" : "moins"}`;

interface Reason {
  icon: IconName;
  text: string;
}

function reasons({ explanation, rules, nameOf }: Props): Reason[] {
  return [
    ...explanation.rules.flatMap(({ rule_id, days }) => {
      const rule = rules.find(({ id }) => id === rule_id);
      if (!rule) return [];
      const sentence = describeRule(rule);
      const text = `Lever une règle de ${nameOf(rule.employee_id)} pour ${listDays(days)} : « ${sentence} »`;
      return { icon: "rules" as const, text };
    }),
    ...explanation.hours.map(
      ({ employee_id, extra_hours }): Reason => ({
        icon: "plus",
        text: `Faire travailler ${nameOf(employee_id)} ${formatExtra(extra_hours)} que prévu`,
      }),
    ),
    ...explanation.staff.map(({ who, day, start, end, missing }) => {
      const people =
        who === "pharmacist"
          ? "un·e pharmacien·ne"
          : `${missing} personne${missing > 1 ? "s" : ""}`;
      const text = `Trouver ${people} en renfort ${listDays([day])}, de ${formatTime(start)} à ${formatTime(end)}`;
      return { icon: "peak" as const, text };
    }),
  ];
}

/** Why the week has no schedule, as what would make one possible. */
export function NoSchedule(props: Props) {
  const { status, hours } = props.explanation;
  const items = reasons(props);
  return (
    <section className="panel blockers" aria-label="Ce qui bloque">
      <Cross out size={84} />
      <div>
        <h2>Pourquoi aucun planning ?</h2>
        {items.length === 0 ? (
          <p>
            {status === "timeout"
              ? "La cause n'a pas été trouvée à temps. Relancez le calcul."
              : "Rien ne bloque : le calcul a seulement manqué de temps. Relancez-le."}
          </p>
        ) : (
          <>
            <p>
              {items.length > 1 ? "Ces changements réunis rendraient" : "Ce changement rendrait"} un
              planning possible :
            </p>
            <ul className="reasons">
              {items.map((item) => (
                <li key={item.text}>
                  <Icon name={item.icon} size={20} />
                  {item.text}
                </li>
              ))}
            </ul>
            <p className="hint">
              {status === "optimal"
                ? "C'est le plus petit changement trouvé, mais d'autres peuvent convenir."
                : "Un changement plus petit existe peut-être."}
            </p>
            {hours.length > 0 && (
              <button
                type="button"
                className="primary"
                disabled={props.busy}
                onClick={props.onAcceptHours}
              >
                Accepter ces heures pour cette semaine
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

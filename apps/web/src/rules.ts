import { type Conflict, type Day, daySchema, type RuleInput } from "@pillbox/schema";
import { DAY_LABELS, MOMENT_LABELS } from "./labels";
import { formatHours, formatTime } from "./shifts";

/** "Ne travaille pas après 18h": the rule without its days nor its week. */
export function describeWhat(rule: RuleInput): string {
  switch (rule.type) {
    case "unavailable":
      return `Indisponible ${MOMENT_LABELS[rule.moment].toLowerCase()}`;
    case "must_be_present":
      return rule.moment === "all_day"
        ? "Doit travailler dans la journée"
        : `Doit être là ${MOMENT_LABELS[rule.moment].toLowerCase()}`;
    case "not_after":
      return `Ne travaille pas après ${formatTime(rule.time)}`;
    case "not_before":
      return `Ne travaille pas avant ${formatTime(rule.time)}`;
    case "day_off":
      return "Ne travaille pas";
    case "max_daily_hours":
      return `Au plus ${formatHours(rule.hours)} par jour`;
  }
}

/** "lundi, mardi et jeudi", in the order of the week. */
export const listDays = (days: Day[]) =>
  new Intl.ListFormat("fr").format(
    daySchema.options
      .filter((day) => days.includes(day))
      .map((day) => DAY_LABELS[day].toLowerCase()),
  );

/** "Ne travaille pas après 18h, lundi et mardi, semaine A" */
export function describeRule(rule: RuleInput): string {
  const everyDay = rule.days.length === 0 || rule.days.length === daySchema.options.length;
  const when = everyDay ? "tous les jours" : listDays(rule.days);
  return `${describeWhat(rule)}, ${when}${rule.week ? `, semaine ${rule.week}` : ""}`;
}

/** What contradictory rules make impossible, as a sentence. */
export function describeConflict(
  conflict: Conflict,
  nameOf: (id: string) => string | undefined,
): string {
  const [week, ...others] = conflict.weeks;
  const when = others.length > 0 ? "" : `, semaine ${week}`;
  const span = others.length > 0 ? "par semaine" : `en semaine ${week}`;
  switch (conflict.type) {
    case "presence":
      return `${nameOf(conflict.employee_id)} doit être là ${listDays(conflict.days)}${when}, mais ses autres règles l'empêchent de travailler à ce moment-là.`;
    case "hours":
      return `Les règles de ${nameOf(conflict.employee_id)} laissent au plus ${formatHours(conflict.most)} ${span}, pour un contrat de ${formatHours(conflict.contract)}.`;
    case "days":
      return `Les jours où ${nameOf(conflict.employee_id)} doit être là font au moins ${formatHours(conflict.least)} ${span}, pour un contrat de ${formatHours(conflict.contract)}.`;
    case "staff": {
      const { who, day, start, end, available, needed } = conflict;
      const slot = `${listDays([day])} de ${formatTime(start)} à ${formatTime(end)}${when}`;
      if (who === "pharmacist") return `Les règles ne laissent aucun·e pharmacien·ne ${slot}.`;
      const people = `${available} personne${available > 1 ? "s" : ""}`;
      return `Les règles laissent ${people} ${slot}, et il en faut ${needed}.`;
    }
  }
}

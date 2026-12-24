import { type Day, daySchema, type RuleInput } from "@pillbox/schema";
import { DAY_LABELS, MOMENT_LABELS } from "./labels";
import { formatHours, formatTime } from "./shifts";

function what(rule: RuleInput): string {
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
  return `${what(rule)}, ${when}${rule.week ? `, semaine ${rule.week}` : ""}`;
}

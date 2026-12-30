import type { Day, Rule } from "@pillbox/schema";
import { daySchema } from "@pillbox/schema";
import { DAY_LABELS, PRIORITY_LABELS } from "./labels";
import { Icon } from "./ui/Icon";

const STRENGTH = { high: 3, medium: 2, low: 1 };

/** How much a rule matters: a padlock when it is never broken, one to three doses otherwise. */
export function PriorityMark({ priority }: { priority: Rule["priority"] }) {
  return (
    <span className={`priority ${priority}`}>
      {priority === "mandatory" ? (
        <Icon name="closed" size={16} />
      ) : (
        <span className="doses" aria-hidden="true">
          {[1, 2, 3].map((dose) => (
            <i key={dose} className={dose <= STRENGTH[priority] ? "full" : undefined} />
          ))}
        </span>
      )}
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

/** A rule as a day in the pill box: the capsule is when the person may work. Decorative. */
export function RuleGlyph({ type, moment }: { type: Rule["type"]; moment?: string | undefined }) {
  return <i className={`rule-glyph ${type} ${moment ?? ""}`} aria-hidden="true" />;
}

/** The six days, with those of the rule filled in. Decorative: the sentence says them too. */
export function DayMarks({ days }: { days: Day[] }) {
  return (
    <span className="day-marks" aria-hidden="true">
      {daySchema.options.map((day) => (
        <i key={day} className={days.length === 0 || days.includes(day) ? "on" : undefined}>
          {DAY_LABELS[day].charAt(0)}
        </i>
      ))}
    </span>
  );
}

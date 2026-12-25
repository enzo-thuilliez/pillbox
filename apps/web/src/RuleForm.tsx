import {
  daySchema,
  type Employee,
  momentSchema,
  prioritySchema,
  type Rule,
  type RuleInput,
  ruleInputSchema,
  weekSchema,
} from "@pillbox/schema";
import { useRef, useState } from "react";
import { FormDialog } from "./FormDialog";
import { DAY_LABELS, MOMENT_LABELS, PRIORITY_LABELS, RULE_LABELS } from "./labels";
import { formatTime, TIMES } from "./shifts";

interface Props {
  employee: Employee;
  rule?: Rule;
  /** What saving this rule would make impossible. */
  findIssues: (rule: RuleInput) => string[];
  onSave: (rule: RuleInput) => Promise<void>;
  onClose: () => void;
}

const TYPES = Object.keys(RULE_LABELS) as Rule["type"][];

export function RuleForm({ employee, rule, findIssues, onSave, onClose }: Props) {
  const [type, setType] = useState<Rule["type"]>(rule?.type ?? "unavailable");
  const warned = useRef<string>(undefined);

  async function submit(fields: FormData) {
    // Only the fields of the chosen type are on screen, so only they are read.
    const input = ruleInputSchema.safeParse({
      employee_id: employee.id,
      type,
      ...(fields.has("moment") && { moment: fields.get("moment") }),
      ...(fields.has("time") && { time: fields.get("time") }),
      ...(fields.has("hours") && { hours: Number(fields.get("hours")) }),
      priority: fields.get("priority"),
      days: fields.getAll("days"),
      week: fields.get("week") || null,
      active: rule?.active ?? true,
    });
    if (!input.success) return "Indiquez un nombre d'heures entre 0,5 et 12, par demi-heure.";
    // Warns once: saving the same rule again means it is wanted.
    const content = JSON.stringify(input.data);
    const issues = warned.current === content ? [] : findIssues(input.data);
    if (issues.length > 0) {
      warned.current = content;
      return `Avec cette règle, une semaine ordinaire n'aura aucun planning possible. ${issues.join(" ")} Enregistrez à nouveau pour garder cette règle quand même.`;
    }
    await onSave(input.data);
  }

  return (
    <FormDialog
      title={`${rule ? "Modifier la règle" : "Nouvelle règle"} : ${employee.name}`}
      onSubmit={submit}
      onClose={onClose}
    >
      <label className="field">
        Règle
        <select value={type} onChange={(event) => setType(event.target.value as Rule["type"])}>
          {TYPES.map((option) => (
            <option key={option} value={option}>
              {RULE_LABELS[option]}
            </option>
          ))}
        </select>
      </label>
      {(type === "unavailable" || type === "must_be_present") && (
        <label className="field">
          Moment
          <select name="moment" defaultValue={rule && "moment" in rule ? rule.moment : "all_day"}>
            {momentSchema.options.map((moment) => (
              <option key={moment} value={moment}>
                {MOMENT_LABELS[moment]}
              </option>
            ))}
          </select>
        </label>
      )}
      {(type === "not_after" || type === "not_before") && (
        <label className="field">
          Heure
          <select
            key={type}
            name="time"
            defaultValue={
              rule && "time" in rule ? rule.time : type === "not_after" ? "18:00" : "10:00"
            }
          >
            {TIMES.map((time) => (
              <option key={time} value={time}>
                {formatTime(time)}
              </option>
            ))}
          </select>
        </label>
      )}
      {type === "max_daily_hours" && (
        <label className="field">
          Heures par jour
          <input
            type="number"
            name="hours"
            defaultValue={rule && "hours" in rule ? rule.hours : 7}
            min={0.5}
            max={12}
            step={0.5}
            required
          />
        </label>
      )}
      <fieldset className="days">
        <legend>Jours (aucun coché : tous les jours)</legend>
        {daySchema.options.map((day) => (
          <label key={day} className="check">
            <input
              type="checkbox"
              name="days"
              value={day}
              defaultChecked={rule?.days.includes(day)}
            />
            {DAY_LABELS[day]}
          </label>
        ))}
      </fieldset>
      <label className="field">
        Semaine
        <select name="week" defaultValue={rule?.week ?? ""}>
          <option value="">A et B</option>
          {weekSchema.options.map((week) => (
            <option key={week} value={week}>
              {week}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Importance
        <select name="priority" defaultValue={rule?.priority ?? "mandatory"}>
          {prioritySchema.options.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABELS[priority]}
            </option>
          ))}
        </select>
      </label>
    </FormDialog>
  );
}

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
import { type ReactNode, useEffect, useRef, useState } from "react";
import { FormDialog } from "./FormDialog";
import { DAY_LABELS, MOMENT_LABELS, RULE_LABELS } from "./labels";
import { PriorityMark, RuleGlyph } from "./RuleMarks";
import { describeRule } from "./rules";
import { TIMES } from "./shifts";
import { TimeField } from "./TimeField";
import { Avatar } from "./ui/Capsule";
import { Choice } from "./ui/Choice";
import { Stepper } from "./ui/Stepper";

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
  const body = useRef<HTMLDivElement>(null);
  const [sentence, setSentence] = useState<string>();

  // Only the fields of the chosen type are on screen, so only they are read.
  const read = (fields: FormData) =>
    ruleInputSchema.safeParse({
      employee_id: employee.id,
      type: fields.get("type"),
      ...(fields.has("moment") && { moment: fields.get("moment") }),
      ...(fields.has("time") && { time: fields.get("time") }),
      ...(fields.has("hours") && { hours: Number(fields.get("hours")) }),
      priority: fields.get("priority"),
      days: fields.getAll("days"),
      week: fields.get("week") || null,
      active: rule?.active ?? true,
    });

  /** Writes the rule as a sentence, to check at a glance that it says what is meant. */
  function preview() {
    const form = body.current?.closest("form");
    const input = form && read(new FormData(form));
    setSentence(input?.success ? describeRule(input.data) : undefined);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: another type shows other fields
  useEffect(preview, [type]);

  async function submit(fields: FormData) {
    const input = read(fields);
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

  const moments = (legend: string) => (
    <Choice
      legend={legend}
      name="moment"
      look="switch"
      options={momentSchema.options.map((moment) => ({
        value: moment,
        label: MOMENT_LABELS[moment],
      }))}
      defaultValue={rule && "moment" in rule ? rule.moment : "all_day"}
    />
  );
  const time = (label: string, usual: string) => (
    <TimeField
      key={type}
      name="time"
      label={label}
      times={TIMES}
      time={rule && "time" in rule ? rule.time : usual}
    />
  );
  /** What each type needs to know, on top of the days. */
  const parameter: Record<Rule["type"], ReactNode> = {
    unavailable: moments("Moment"),
    must_be_present: moments("Moment"),
    not_after: time("Heure", "18:00"),
    not_before: time("Heure", "10:00"),
    day_off: null,
    max_daily_hours: (
      <Stepper
        label="Heures par jour"
        name="hours"
        defaultValue={rule && "hours" in rule ? rule.hours : 7}
        min={0.5}
        max={12}
        step={0.5}
      />
    ),
  };

  return (
    <FormDialog
      title={`${rule ? "Modifier la règle" : "Nouvelle règle"} : ${employee.name}`}
      icon={<Avatar name={employee.name} role={employee.role} />}
      detail="Choisissez ce qu'il faut respecter, quand, et à quel point c'est important."
      onSubmit={submit}
      onClose={onClose}
      summary={
        sentence && (
          <p className="rule-preview">
            <span>En clair</span>« {sentence} »
          </p>
        )
      }
    >
      <div ref={body} className={`rule-form ${employee.role}`} onChange={preview}>
        <Choice
          legend="Règle"
          name="type"
          className="rule-types"
          options={TYPES.map((option) => ({
            value: option,
            label: (
              <>
                <RuleGlyph type={option} />
                {RULE_LABELS[option]}
              </>
            ),
          }))}
          value={type}
          onChange={setType}
        />
        {parameter[type]}
        <fieldset className="choice chips by-three">
          <legend>Jours</legend>
          <div className="choice-options">
            {daySchema.options.map((day) => (
              <label key={day}>
                <input
                  type="checkbox"
                  name="days"
                  value={day}
                  defaultChecked={rule?.days.includes(day)}
                />
                {DAY_LABELS[day]}
              </label>
            ))}
          </div>
          <p className="hint">Aucun jour choisi : la règle vaut tous les jours.</p>
        </fieldset>
        <Choice
          legend="Semaine"
          name="week"
          look="switch"
          options={[
            { value: "", label: "A et B" },
            ...weekSchema.options.map((week) => ({ value: week, label: `Semaine ${week}` })),
          ]}
          defaultValue={rule?.week ?? ""}
        />
        <Choice
          legend="Importance"
          name="priority"
          className="priorities"
          hint="Une règle obligatoire est toujours respectée. Les autres le sont autant que possible."
          options={prioritySchema.options.map((priority) => ({
            value: priority,
            label: <PriorityMark priority={priority} />,
          }))}
          defaultValue={rule?.priority ?? "mandatory"}
        />
      </div>
    </FormDialog>
  );
}

import {
  type Conflict,
  type Employee,
  findConflicts,
  type Rule,
  type RuleInput,
} from "@pillbox/schema";
import { useCallback, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { addRule, deleteRule, getEmployees, getRules, putRule } from "./api";
import { failureDetail, reportFailure } from "./failures";
import { RuleForm } from "./RuleForm";
import { DayMarks, PriorityMark, RuleGlyph } from "./RuleMarks";
import { describeConflict, describeRule, describeWhat } from "./rules";
import { Avatar } from "./ui/Capsule";
import { Choice } from "./ui/Choice";
import { Empty } from "./ui/Empty";
import { Icon } from "./ui/Icon";
import { Problem } from "./ui/Problem";
import { toast } from "./ui/toast";
import { Loading } from "./ui/Waiting";

const FILTERS = {
  all: { label: "Toutes", keeps: () => true },
  mandatory: {
    label: "Obligatoires",
    keeps: ({ active, priority }: Rule) => active && priority === "mandatory",
  },
  preferences: {
    label: "Préférences",
    keeps: ({ active, priority }: Rule) => active && priority !== "mandatory",
  },
  off: { label: "Désactivées", keeps: ({ active }: Rule) => !active },
};
type Filter = keyof typeof FILTERS;

/** What the solver must respect, or should try to, for each person. */
export function RulesScreen() {
  const [data, setData] = useState<{ employees: Employee[]; rules: Rule[] }>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<{ employee: Employee; rule?: Rule }>();

  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      const [employees, rules] = await Promise.all([getEmployees(), getRules()]);
      setData({ employees: employees.filter(({ active }) => active), rules });
      setError(undefined);
    } catch (cause) {
      setError(failureDetail(cause));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle({ id, ...rule }: Rule) {
    const show = (active: boolean) =>
      setData(
        (current) =>
          current && {
            ...current,
            rules: current.rules.map((other) => (other.id === id ? { ...other, active } : other)),
          },
      );
    // The switch answers at once, and goes back if the server refuses.
    show(!rule.active);
    try {
      await putRule(id, { ...rule, active: !rule.active });
      await load();
      toast.done(rule.active ? "La règle ne s'applique plus." : "La règle s'applique de nouveau.");
    } catch (cause) {
      show(rule.active);
      reportFailure("La règle n'a pas changé.", cause);
    }
  }

  async function remove({ id, ...rule }: Rule) {
    const restore = async () => {
      try {
        await addRule(rule);
        await load();
        toast.done("La règle est de retour.");
      } catch (cause) {
        reportFailure("La règle n'a pas pu être remise.", cause);
      }
    };
    try {
      await deleteRule(id);
      await load();
      toast.done({
        title: "Règle supprimée.",
        detail: describeRule({ id, ...rule } as Rule),
        action: { label: "Annuler la suppression", run: restore },
      });
    } catch (cause) {
      reportFailure("La règle n'est pas supprimée.", cause);
    }
  }

  async function save(input: RuleInput) {
    await (editing?.rule ? putRule(editing.rule.id, input) : addRule(input));
    setEditing(undefined);
    await load();
    toast.done("La règle est enregistrée.");
  }

  const conflicts = useMemo(() => (data ? findConflicts(data.employees, data.rules) : []), [data]);
  const describe = (conflict: Conflict) =>
    describeConflict(conflict, (id) => data?.employees.find((person) => person.id === id)?.name);

  /** Only what the rule adds to the conflicts already on screen. */
  function findIssues(input: RuleInput): string[] {
    if (!data) return [];
    const others = data.rules.filter(({ id }) => id !== editing?.rule?.id);
    const known = new Set(conflicts.map(describe));
    return findConflicts(data.employees, [...others, input])
      .map(describe)
      .filter((sentence) => !known.has(sentence));
  }

  /** Brings the rules of someone on screen, whatever the filter. */
  function goTo(employeeId: string) {
    flushSync(() => setFilter("all"));
    document.getElementById(`rules-${employeeId}`)?.focus();
  }

  const people = (data?.employees ?? []).map((employee) => {
    const rules = data?.rules.filter((rule) => rule.employee_id === employee.id) ?? [];
    return { employee, rules, shown: rules.filter(FILTERS[filter].keeps) };
  });
  const total = people.flatMap(({ rules }) => rules);
  const withRules = people.filter(({ shown }) => shown.length > 0);
  const without = people.filter(({ rules }) => rules.length === 0);

  return (
    <>
      <header>
        <h1>Règles</h1>
      </header>
      <div className="explain">
        <Icon name="rules" size={30} />
        <p>
          <strong>Une règle obligatoire est toujours respectée.</strong> Les autres sont des
          préférences : elles le sont autant que possible.
        </p>
      </div>
      {error && <Problem title="Impossible d'afficher les règles" detail={error} onRetry={load} />}
      {!data && !error && <Loading label="Chargement des règles…" />}
      {data?.employees.length === 0 && (
        <Empty
          title="Pas encore d'équipe"
          detail="Une règle concerne toujours une personne. Ajoutez d'abord des personnes à l'équipe."
        >
          <a className="button" href="#equipe">
            <Icon name="team" />
            Aller à l'équipe
          </a>
        </Empty>
      )}
      {conflicts.length > 0 && (
        <section className="conflicts" aria-label="Règles contradictoires">
          <span className="conflicts-icon">
            <Icon name="alert" size={26} />
          </span>
          <div>
            <h2>Des règles se contredisent</h2>
            <p>Tant qu'elles restent ainsi, une semaine ordinaire n'a aucun planning possible.</p>
            <ul>
              {conflicts.map((conflict) => {
                const sentence = describe(conflict);
                const id = "employee_id" in conflict ? conflict.employee_id : undefined;
                const person = data?.employees.find((employee) => employee.id === id);
                return (
                  <li key={sentence}>
                    <span>{sentence}</span>
                    {person && (
                      <button type="button" className="small" onClick={() => goTo(person.id)}>
                        Voir les règles de {person.name}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <p>
              <strong>Que faire ?</strong> Modifiez ou désactivez une des règles obligatoires
              concernées, ou passez-la en préférence.
            </p>
          </div>
        </section>
      )}
      {total.length > 0 && (
        <Choice
          legend="Règles à afficher"
          hideLegend
          name="filter"
          className="rule-filter"
          options={(Object.keys(FILTERS) as Filter[]).map((option) => ({
            value: option,
            label: (
              <>
                {FILTERS[option].label}{" "}
                <span className="count">{total.filter(FILTERS[option].keeps).length}</span>
              </>
            ),
          }))}
          value={filter}
          onChange={setFilter}
        />
      )}
      {people.length > 0 && total.length === 0 && (
        <Empty
          title="Aucune règle pour le moment"
          detail="Quelqu'un ne travaille jamais le mercredi, ou doit partir à 18h ? Choisissez son nom ci-dessous pour l'écrire."
        />
      )}
      {total.length > 0 && withRules.length === 0 && (
        <p className="nothing" role="status">
          Aucune règle de ce type. Choisissez « Toutes » pour revoir les autres.
        </p>
      )}
      <div className="people-rules">
        {withRules.map(({ employee, rules, shown }) => (
          <section
            key={employee.id}
            id={`rules-${employee.id}`}
            className={`person-rules ${employee.role}`}
            aria-label={employee.name}
            tabIndex={-1}
          >
            <div className="person-rules-head">
              <Avatar name={employee.name} role={employee.role} />
              <h2>
                {employee.name}
                <small>{rules.length > 1 ? `${rules.length} règles` : "1 règle"}</small>
              </h2>
              <button
                type="button"
                className="small"
                aria-label={`Ajouter une règle pour ${employee.name}`}
                onClick={() => setEditing({ employee })}
              >
                <Icon name="plus" size={18} />
                Ajouter
              </button>
            </div>
            <ul>
              {shown.map((rule) => (
                <RuleItem
                  key={rule.id}
                  rule={rule}
                  onEdit={() => setEditing({ employee, rule })}
                  onToggle={() => toggle(rule)}
                  onDelete={() => remove(rule)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {filter === "all" && without.length > 0 && (
        <section className="no-rules" aria-labelledby="no-rules">
          <h2 id="no-rules">{total.length > 0 ? "Sans règle particulière" : "Pour qui ?"}</h2>
          <p className="hint">Choisissez un nom pour ajouter une règle.</p>
          <div>
            {without.map(({ employee }) => (
              <button
                key={employee.id}
                type="button"
                aria-label={`Ajouter une règle pour ${employee.name}`}
                onClick={() => setEditing({ employee })}
              >
                <Avatar name={employee.name} role={employee.role} />
                <span>{employee.name}</span>
                <Icon name="plus" size={18} />
              </button>
            ))}
          </div>
        </section>
      )}
      {editing && (
        <RuleForm
          {...editing}
          findIssues={findIssues}
          onSave={save}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}

interface ItemProps {
  rule: Rule;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}

function RuleItem({ rule, onEdit, onToggle, onDelete }: ItemProps) {
  const sentence = describeRule(rule);
  return (
    <li className={rule.active ? "rule" : "rule off"}>
      <RuleGlyph type={rule.type} moment={"moment" in rule ? rule.moment : undefined} />
      <div className="rule-text">
        <strong aria-hidden="true">{describeWhat(rule)}</strong>
        <span className="visually-hidden">{sentence}</span>
        <span className="rule-tags">
          <PriorityMark priority={rule.priority} />
          <DayMarks days={rule.days} />
          {rule.week && <span aria-hidden="true">Semaine {rule.week}</span>}
          {!rule.active && <span className="rule-off">Désactivée</span>}
        </span>
      </div>
      <div className="rule-actions">
        <button
          type="button"
          className="switch-button"
          title={rule.active ? "Désactiver" : "Réactiver"}
          aria-label={`${rule.active ? "Désactiver" : "Réactiver"} : ${sentence}`}
          onClick={onToggle}
        >
          <i aria-hidden="true" />
        </button>
        <button
          type="button"
          className="quiet icon-only"
          title="Modifier"
          aria-label={`Modifier : ${sentence}`}
          onClick={onEdit}
        >
          <Icon name="edit" />
        </button>
        <button
          type="button"
          className="quiet icon-only"
          title="Supprimer"
          aria-label={`Supprimer : ${sentence}`}
          onClick={onDelete}
        >
          <Icon name="trash" />
        </button>
      </div>
    </li>
  );
}

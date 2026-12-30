import {
  type Conflict,
  type Employee,
  findConflicts,
  type Rule,
  type RuleInput,
} from "@pillbox/schema";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addRule, deleteRule, getEmployees, getRules, putRule } from "./api";
import { failureDetail, reportFailure } from "./failures";
import { PRIORITY_LABELS } from "./labels";
import { RuleForm } from "./RuleForm";
import { describeConflict, describeRule } from "./rules";
import { Problem } from "./ui/Problem";
import { toast } from "./ui/toast";
import { Loading } from "./ui/Waiting";

/** What the solver must respect, or should try to, for each person. */
export function RulesScreen() {
  const [data, setData] = useState<{ employees: Employee[]; rules: Rule[] }>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<{ employee: Employee; rule?: Rule }>();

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
    try {
      await putRule(id, { ...rule, active: !rule.active });
      await load();
      toast.done(rule.active ? "La règle ne s'applique plus." : "La règle s'applique de nouveau.");
    } catch (cause) {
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

  return (
    <>
      <header>
        <h1>Règles</h1>
      </header>
      <p className="hint">
        Une règle obligatoire est toujours respectée. Les autres le sont autant que possible.
      </p>
      {error && <Problem title="Impossible d'afficher les règles" detail={error} onRetry={load} />}
      {!data && !error && <Loading label="Chargement des règles…" />}
      {data?.employees.length === 0 && <p>Ajoutez d'abord des personnes à l'équipe.</p>}
      {conflicts.length > 0 && (
        <section className="panel" aria-label="Règles contradictoires">
          <h2>Des règles se contredisent</h2>
          <ul className="reasons">
            {conflicts.map(describe).map((sentence) => (
              <li key={sentence}>{sentence}</li>
            ))}
          </ul>
          <p className="hint">
            Une semaine ordinaire n'a aucun planning possible. Modifiez ou désactivez une des règles
            obligatoires concernées.
          </p>
        </section>
      )}
      {data?.employees.map((employee) => {
        const rules = data.rules.filter((rule) => rule.employee_id === employee.id);
        return (
          <section key={employee.id} className="panel" aria-label={employee.name}>
            <div className="panel-head">
              <h2>{employee.name}</h2>
              <button
                type="button"
                aria-label={`Ajouter une règle pour ${employee.name}`}
                onClick={() => setEditing({ employee })}
              >
                Ajouter une règle
              </button>
            </div>
            {rules.length > 0 && (
              <ul>
                {rules.map((rule) => (
                  <RuleItem
                    key={rule.id}
                    rule={rule}
                    onEdit={() => setEditing({ employee, rule })}
                    onToggle={() => toggle(rule)}
                    onDelete={() => remove(rule)}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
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
    <li className="rule">
      <span className={rule.active ? undefined : "off"}>
        {sentence}
        <span className={`badge ${rule.priority}`}>{PRIORITY_LABELS[rule.priority]}</span>
        {!rule.active && <span className="badge">Désactivée</span>}
      </span>
      <span className="rule-actions">
        <button type="button" aria-label={`Modifier : ${sentence}`} onClick={onEdit}>
          Modifier
        </button>
        <button
          type="button"
          aria-label={`${rule.active ? "Désactiver" : "Réactiver"} : ${sentence}`}
          onClick={onToggle}
        >
          {rule.active ? "Désactiver" : "Réactiver"}
        </button>
        <button type="button" aria-label={`Supprimer : ${sentence}`} onClick={onDelete}>
          Supprimer
        </button>
      </span>
    </li>
  );
}

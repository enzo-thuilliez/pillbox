import type { Employee, Rule, RuleInput } from "@pillbox/schema";
import { useCallback, useEffect, useState } from "react";
import { addRule, deleteRule, getEmployees, getRules, putRule } from "./api";
import { PRIORITY_LABELS } from "./labels";
import { RuleForm } from "./RuleForm";
import { describeRule } from "./rules";

/** What the solver must respect, or should try to, for each person. */
export function RulesScreen() {
  const [data, setData] = useState<{ employees: Employee[]; rules: Rule[] }>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<{ employee: Employee; rule?: Rule }>();

  const load = useCallback(async () => {
    try {
      const [employees, rules] = await Promise.all([getEmployees(), getRules()]);
      setData({ employees: employees.filter(({ active }) => active), rules });
    } catch {
      setError("Impossible de charger les règles. Rechargez la page pour réessayer.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function change(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
      await load();
    } catch {
      setError("L'opération a échoué. Réessayez.");
    }
  }

  async function save(input: RuleInput) {
    await (editing?.rule ? putRule(editing.rule.id, input) : addRule(input));
    setEditing(undefined);
    await load();
  }

  return (
    <>
      <header>
        <h1>Règles</h1>
      </header>
      <p className="hint">
        Une règle obligatoire est toujours respectée. Les autres le sont autant que possible.
      </p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Chargement des règles…</p>}
      {data?.employees.length === 0 && <p>Ajoutez d'abord des personnes à l'équipe.</p>}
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
                    onToggle={() => {
                      const { id, ...input } = rule;
                      change(() => putRule(id, { ...input, active: !rule.active }));
                    }}
                    onDelete={() => change(() => deleteRule(rule.id))}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {editing && <RuleForm {...editing} onSave={save} onClose={() => setEditing(undefined)} />}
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
        <button
          type="button"
          aria-label={`Supprimer : ${sentence}`}
          onClick={() => window.confirm(`Supprimer cette règle ?\n\n${sentence}`) && onDelete()}
        >
          Supprimer
        </button>
      </span>
    </li>
  );
}

import {
  type Employee,
  type EmployeeInput,
  employeeInputSchema,
  roleSchema,
} from "@pillbox/schema";
import { useCallback, useEffect, useState } from "react";
import { addEmployee, getEmployees, putEmployee } from "./api";
import { BackupPanel } from "./BackupPanel";
import { FormDialog } from "./FormDialog";
import { failureDetail } from "./failures";
import { ROLE_LABELS } from "./labels";
import { formatHours } from "./shifts";
import { Problem } from "./ui/Problem";
import { toast } from "./ui/toast";
import { Loading } from "./ui/Waiting";

/** Who works in the pharmacy. People who left stay listed: their past weeks still name them. */
export function TeamScreen() {
  const [employees, setEmployees] = useState<Employee[]>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<Employee | "new">();

  const load = useCallback(() => {
    setError(undefined);
    getEmployees()
      .then(setEmployees)
      .catch((cause) => setError(failureDetail(cause)));
  }, []);
  useEffect(load, [load]);

  async function save(input: EmployeeInput) {
    const saved =
      editing === "new" || !editing
        ? await addEmployee(input)
        : await putEmployee(editing.id, input);
    setEmployees((current = []) =>
      current.some(({ id }) => id === saved.id)
        ? current.map((employee) => (employee.id === saved.id ? saved : employee))
        : [...current, saved],
    );
    setEditing(undefined);
    toast.done(
      editing === "new"
        ? {
            title: `${saved.name} rejoint l'équipe.`,
            detail: "Ajoutez ses horaires dans le planning de référence.",
          }
        : `La fiche de ${saved.name} est à jour.`,
    );
  }

  const active = employees?.filter((employee) => employee.active) ?? [];
  const gone = employees?.filter((employee) => !employee.active) ?? [];

  return (
    <>
      <header>
        <h1>Équipe</h1>
        <button
          type="button"
          className="primary"
          disabled={!employees}
          onClick={() => setEditing("new")}
        >
          Ajouter une personne
        </button>
      </header>
      {error && <Problem title="Impossible d'afficher l'équipe" detail={error} onRetry={load} />}
      {!employees && !error && <Loading label="Chargement de l'équipe…" />}
      {employees && active.length === 0 && <p>Personne dans l'équipe pour le moment.</p>}
      {active.length > 0 && <EmployeeTable employees={active} onEdit={setEditing} />}
      {gone.length > 0 && (
        <section>
          <h2 className="section">Ne font plus partie de l'équipe</h2>
          <EmployeeTable employees={gone} onEdit={setEditing} />
        </section>
      )}
      {employees && <BackupPanel onRestored={load} />}
      {editing && (
        <EmployeeForm
          employee={editing === "new" ? undefined : editing}
          onSave={save}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}

function EmployeeTable({
  employees,
  onEdit,
}: {
  employees: Employee[];
  onEdit: (employee: Employee) => void;
}) {
  return (
    <div className="table-scroll">
      <table className="list">
        <thead>
          <tr>
            <th scope="col">Nom</th>
            <th scope="col">Semaine A</th>
            <th scope="col">Semaine B</th>
            <th scope="col">Notes</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {employees.map((employee) => (
            <tr key={employee.id}>
              <th scope="row">
                {employee.name}
                <span className={`role ${employee.role}`}>{ROLE_LABELS[employee.role]}</span>
              </th>
              <td>{formatHours(employee.hours_a)}</td>
              <td>{formatHours(employee.hours_b)}</td>
              <td className="notes">{employee.notes}</td>
              <td>
                <button
                  type="button"
                  aria-label={`Modifier ${employee.name}`}
                  onClick={() => onEdit(employee)}
                >
                  Modifier
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface FormProps {
  employee: Employee | undefined;
  onSave: (employee: EmployeeInput) => Promise<void>;
  onClose: () => void;
}

function EmployeeForm({ employee, onSave, onClose }: FormProps) {
  async function submit(fields: FormData) {
    const input = employeeInputSchema.safeParse({
      name: fields.get("name"),
      role: fields.get("role"),
      hours_a: Number(fields.get("hours_a")),
      hours_b: Number(fields.get("hours_b")),
      active: fields.has("active"),
      notes: fields.get("notes"),
    });
    if (!input.success) return "Indiquez un nom, et des heures entre 0 et 60, par demi-heure.";
    await onSave(input.data);
  }

  return (
    <FormDialog
      title={employee ? `Modifier ${employee.name}` : "Ajouter une personne"}
      onSubmit={submit}
      onClose={onClose}
    >
      <label className="field">
        Nom
        <input name="name" defaultValue={employee?.name} maxLength={80} required />
      </label>
      <label className="field">
        Métier
        <select name="role" defaultValue={employee?.role}>
          {roleSchema.options.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
      </label>
      <div className="row">
        {(["hours_a", "hours_b"] as const).map((field) => (
          <label key={field} className="field">
            Heures, semaine {field === "hours_a" ? "A" : "B"}
            <input
              type="number"
              name={field}
              defaultValue={employee?.[field] ?? 35}
              min={0}
              max={60}
              step={0.5}
              required
            />
          </label>
        ))}
      </div>
      <label className="field">
        Notes (jamais envoyées au copilote ni au solveur)
        <textarea name="notes" defaultValue={employee?.notes} maxLength={500} rows={3} />
      </label>
      <label className="check">
        <input type="checkbox" name="active" defaultChecked={employee?.active ?? true} />
        Fait partie de l'équipe
      </label>
    </FormDialog>
  );
}

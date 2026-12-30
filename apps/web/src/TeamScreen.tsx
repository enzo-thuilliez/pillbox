import {
  daySchema,
  type Employee,
  type EmployeeInput,
  employeeInputSchema,
  type Role,
  roleSchema,
  type Schedule,
  type Week,
  type WeekSchedule,
  weekSchema,
} from "@pillbox/schema";
import { useCallback, useEffect, useId, useState } from "react";
import { addEmployee, getEmployees, getSchedule, putEmployee } from "./api";
import { BackupPanel } from "./BackupPanel";
import { FormDialog } from "./FormDialog";
import { failureDetail } from "./failures";
import { ROLE_LABELS } from "./labels";
import { listDays } from "./rules";
import { contractHours, formatHours } from "./shifts";
import { Avatar, type Slot, Tray } from "./ui/Capsule";
import { Choice } from "./ui/Choice";
import { Empty } from "./ui/Empty";
import { Icon } from "./ui/Icon";
import { Problem } from "./ui/Problem";
import { Stepper } from "./ui/Stepper";
import { toast } from "./ui/toast";
import { Loading } from "./ui/Waiting";

/** Who works in the pharmacy. People who left stay listed: their past weeks still name them. */
export function TeamScreen() {
  const [employees, setEmployees] = useState<Employee[]>();
  /** Only decorates the cards: without it they still say everything else. */
  const [schedule, setSchedule] = useState<Schedule | "failed">();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<Employee | "new">();
  const [chosen, setChosen] = useState<Role | "all">("all");

  const load = useCallback(() => {
    setError(undefined);
    getEmployees()
      .then(setEmployees)
      .catch((cause) => setError(failureDetail(cause)));
    getSchedule()
      .then(setSchedule)
      .catch(() => setSchedule("failed"));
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
    // What was just saved must be on screen.
    setChosen("all");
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
  const groups = roleSchema.options
    .map((role) => ({ role, people: active.filter((employee) => employee.role === role) }))
    .filter(({ people }) => people.length > 0);
  const shown = groups.filter(({ role }) => chosen === "all" || role === chosen);

  return (
    <>
      <header>
        <h1>Équipe</h1>
        <button
          type="button"
          className="primary team-add"
          disabled={!employees}
          onClick={() => setEditing("new")}
        >
          <Icon name="plus" />
          Ajouter une personne
        </button>
      </header>
      {error && <Problem title="Impossible d'afficher l'équipe" detail={error} onRetry={load} />}
      {!employees && !error && <Loading label="Chargement de l'équipe…" />}
      {employees && active.length === 0 && (
        <Empty
          title="Personne dans l'équipe pour le moment"
          detail="Ajoutez chaque personne avec son métier et ses heures. Vous avez déjà une sauvegarde ? Restaurez-la plus bas."
        >
          <button type="button" className="primary" onClick={() => setEditing("new")}>
            <Icon name="plus" />
            Commencer l'équipe
          </button>
        </Empty>
      )}
      {active.length > 0 && (
        <Choice
          legend="Métier à afficher"
          hideLegend
          name="shown"
          className="team-summary"
          options={[
            { value: "all" as const, label: <Summary label="Toute l'équipe" people={active} /> },
            ...groups.map(({ role, people }) => ({
              value: role,
              className: role,
              label: <Summary label={ROLE_LABELS[role]} people={people} />,
            })),
          ]}
          value={chosen}
          onChange={setChosen}
        />
      )}
      {schedule === "failed" && active.length > 0 && (
        <p className="nothing" role="status">
          Les jours travaillés ne s'affichent pas pour le moment. Le reste est à jour.
        </p>
      )}
      <ul className="team">
        {shown
          .flatMap(({ people }) => people)
          .map((employee, index) => (
            <PersonCard
              key={employee.id}
              employee={employee}
              schedule={schedule}
              index={index}
              onEdit={() => setEditing(employee)}
            />
          ))}
      </ul>
      {gone.length > 0 && (
        <section className="gone">
          <h2>Ne font plus partie de l'équipe</h2>
          <p className="hint">Leurs anciennes semaines gardent leur nom.</p>
          <ul>
            {gone.map((employee) => (
              <li key={employee.id}>
                <Avatar name={employee.name} role={employee.role} />
                <span className="person-name">
                  <strong>{employee.name}</strong>
                  <span>{ROLE_LABELS[employee.role]}</span>
                </span>
                <EditButton employee={employee} onEdit={() => setEditing(employee)} />
              </li>
            ))}
          </ul>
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

/** "Conditionneur·euse" is wider than a phone allows: it may go on after the dot. */
const breakable = (label: string) => label.replace("·", "·\u200b");

/** A group of people in figures: how many, and the hours of their contracts. */
function Summary({ label, people }: { label: string; people: Employee[] }) {
  const hours = (week: Week) =>
    formatHours(people.reduce((total, employee) => total + contractHours(employee, week), 0));
  return (
    <>
      <span className="summary-count">{people.length}</span>
      <span className="summary-text">
        <strong>{breakable(label)}</strong>
        <span>
          <span>A : {hours("A")}</span> <span>B : {hours("B")}</span>
        </span>
      </span>
    </>
  );
}

function EditButton({ employee, onEdit }: { employee: Employee; onEdit: () => void }) {
  return (
    <button
      type="button"
      className="small"
      aria-label={`Modifier ${employee.name}`}
      onClick={onEdit}
    >
      <Icon name="edit" size={16} />
      Modifier
    </button>
  );
}

/** Which half-days someone works. A shift that goes past 14:00 fills the afternoon too. */
const slotsOf = (week: WeekSchedule, employeeId: string): [Slot, Slot][] =>
  daySchema.options.map((day) => {
    const shifts = week[employeeId]?.[day] ?? [];
    return [
      shifts.some(({ start }) => start < "13:00") ? "full" : "empty",
      shifts.some(({ end }) => end > "14:00") ? "full" : "empty",
    ];
  });

const workedDays = (week: WeekSchedule, employeeId: string) =>
  daySchema.options.filter((day) => week[employeeId]?.[day]?.length);

interface CardProps {
  employee: Employee;
  schedule: Schedule | "failed" | undefined;
  index: number;
  onEdit: () => void;
}

function PersonCard({ employee, schedule, index, onEdit }: CardProps) {
  const { id, name, role, notes } = employee;
  const known = schedule === "failed" ? undefined : schedule;
  const planned = known && weekSchema.options.some((week) => workedDays(known[week], id).length);
  return (
    <li className={`person ${role}`} style={{ "--at": Math.min(index, 8) } as React.CSSProperties}>
      <div className="person-head">
        <Avatar name={name} role={role} />
        <span className="person-name">
          <strong>{name}</strong>
          <span>{ROLE_LABELS[role]}</span>
        </span>
        <EditButton employee={employee} onEdit={onEdit} />
      </div>
      <div className="person-weeks">
        {weekSchema.options.map((week) => {
          const days = known ? workedDays(known[week], id) : [];
          return (
            <div key={week}>
              <span>Semaine {week}</span>
              <strong>{formatHours(contractHours(employee, week))}</strong>
              {schedule !== "failed" && (
                <Tray
                  days={slotsOf(known?.[week] ?? {}, id)}
                  role={role}
                  {...(known && {
                    label: days.length > 0 ? `Travaille ${listDays(days)}` : "Aucun horaire",
                  })}
                />
              )}
            </div>
          );
        })}
      </div>
      {known && !planned && (
        <p className="person-todo">
          Pas encore d'horaires. <a href="#reference">Remplir sa semaine type</a>
        </p>
      )}
      {notes && <p className="person-notes">{notes}</p>}
    </li>
  );
}

interface FormProps {
  employee: Employee | undefined;
  onSave: (employee: EmployeeInput) => Promise<void>;
  onClose: () => void;
}

function EmployeeForm({ employee, onSave, onClose }: FormProps) {
  const activeHint = useId();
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
      icon={employee ? <Avatar name={employee.name} role={employee.role} /> : <Icon name="team" />}
      detail={
        employee
          ? "Son métier et les heures de son contrat."
          : "Son métier et les heures de son contrat. Vous remplirez ses horaires ensuite."
      }
      onSubmit={submit}
      onClose={onClose}
    >
      <label className="field">
        Nom
        <input
          name="name"
          defaultValue={employee?.name}
          maxLength={80}
          autoComplete="off"
          required
        />
      </label>
      <Choice
        legend="Métier"
        name="role"
        className="roles"
        options={roleSchema.options.map((role) => ({
          value: role,
          label: ROLE_LABELS[role],
          className: role,
        }))}
        defaultValue={employee?.role ?? roleSchema.options[0]}
      />
      <div className="pair">
        {weekSchema.options.map((week) => (
          <Stepper
            key={week}
            label={`Heures, semaine ${week}`}
            name={week === "A" ? "hours_a" : "hours_b"}
            defaultValue={employee ? contractHours(employee, week) : 35}
            min={0}
            max={60}
            step={0.5}
          />
        ))}
      </div>
      <label className="field">
        Notes (jamais envoyées au copilote ni au solveur)
        <textarea name="notes" defaultValue={employee?.notes} maxLength={500} rows={2} />
      </label>
      <div className="field">
        <label className="toggle">
          <input
            type="checkbox"
            name="active"
            defaultChecked={employee?.active ?? true}
            aria-describedby={activeHint}
          />
          Fait partie de l'équipe
        </label>
        <p id={activeHint} className="hint">
          Désactivez si la personne s'en va : elle ne sera plus planifiée, mais ses anciennes
          semaines gardent son nom.
        </p>
      </div>
    </FormDialog>
  );
}

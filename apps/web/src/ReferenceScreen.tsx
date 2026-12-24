import {
  type Day,
  type Employee,
  type Schedule,
  type Shift,
  type Week,
  weekSchema,
} from "@pillbox/schema";
import { useEffect, useState } from "react";
import { getEmployees, getSchedule, putDay } from "./api";
import { ScheduleTable } from "./ScheduleTable";
import { ShiftEditor } from "./ShiftEditor";

interface Data {
  employees: Employee[];
  schedule: Schedule;
}

/** The two-week pattern every dated week starts from. */
export function ReferenceScreen() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<string>();
  const [week, setWeek] = useState<Week>("A");
  const [editing, setEditing] = useState<{ employee: Employee; day: Day }>();

  useEffect(() => {
    Promise.all([getEmployees(), getSchedule()])
      .then(([employees, schedule]) =>
        setData({ employees: employees.filter((employee) => employee.active), schedule }),
      )
      .catch(() =>
        setError("Impossible de charger le planning. Rechargez la page pour réessayer."),
      );
  }, []);

  async function save(employee: Employee, day: Day, shifts: Shift[]) {
    const saved = await putDay(week, employee.id, day, shifts);
    setData((current) => {
      if (!current) return current;
      const schedule = structuredClone(current.schedule);
      schedule[week][employee.id] = { ...schedule[week][employee.id], [day]: saved };
      return { ...current, schedule };
    });
    setEditing(undefined);
  }

  async function exportExcel({ employees, schedule }: Data) {
    try {
      // Loaded on demand: most visits do not export.
      const { downloadSchedule } = await import("./excel");
      await downloadSchedule(employees, schedule);
    } catch {
      setError("L'export Excel a échoué. Réessayez.");
    }
  }

  return (
    <>
      <header>
        <h1>Planning de référence</h1>
        <fieldset className="weeks">
          <legend className="visually-hidden">Semaine du cycle</legend>
          {weekSchema.options.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="week"
                checked={week === option}
                onChange={() => setWeek(option)}
              />
              Semaine {option}
            </label>
          ))}
        </fieldset>
        <button type="button" disabled={!data} onClick={() => data && exportExcel(data)}>
          Exporter en Excel
        </button>
      </header>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Chargement du planning…</p>}
      {data?.employees.length === 0 && <p>Aucun employé actif pour le moment.</p>}
      {data && data.employees.length > 0 && (
        <ScheduleTable
          employees={data.employees}
          schedule={data.schedule[week]}
          week={week}
          onEdit={(employee, day) => setEditing({ employee, day })}
        />
      )}
      {data && editing && (
        <ShiftEditor
          {...editing}
          week={week}
          shifts={data.schedule[week][editing.employee.id]?.[editing.day] ?? []}
          onSave={(shifts) => save(editing.employee, editing.day, shifts)}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}

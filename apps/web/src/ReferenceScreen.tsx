import {
  type Day,
  type Employee,
  type Schedule,
  type Shift,
  type Week,
  weekSchema,
} from "@pillbox/schema";
import { useCallback, useEffect, useState } from "react";
import { getEmployees, getSchedule, putDay } from "./api";
import { failureDetail, reportFailure } from "./failures";
import { DAY_LABELS } from "./labels";
import { ScheduleTable } from "./ScheduleTable";
import { ShiftEditor } from "./ShiftEditor";
import { Problem } from "./ui/Problem";
import { toast } from "./ui/toast";
import { Loading } from "./ui/Waiting";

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

  const load = useCallback(() => {
    setError(undefined);
    Promise.all([getEmployees(), getSchedule()])
      .then(([employees, schedule]) =>
        setData({ employees: employees.filter((employee) => employee.active), schedule }),
      )
      .catch((cause) => setError(failureDetail(cause)));
  }, []);
  useEffect(load, [load]);

  async function save(employee: Employee, day: Day, shifts: Shift[]) {
    const saved = await putDay(week, employee.id, day, shifts);
    setData((current) => {
      if (!current) return current;
      const schedule = structuredClone(current.schedule);
      schedule[week][employee.id] = { ...schedule[week][employee.id], [day]: saved };
      return { ...current, schedule };
    });
    setEditing(undefined);
    toast.done(`${DAY_LABELS[day]} de ${employee.name}, semaine ${week} : c'est enregistré.`);
  }

  async function exportExcel({ employees, schedule }: Data) {
    try {
      // Loaded on demand: most visits do not export.
      const { downloadSchedule } = await import("./excel");
      await downloadSchedule(employees, schedule);
      toast.done("Le fichier Excel est téléchargé.");
    } catch (cause) {
      reportFailure("Le fichier Excel n'a pas pu être créé.", cause);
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

      {error && <Problem title="Impossible d'afficher le planning" detail={error} onRetry={load} />}
      {!data && !error && <Loading label="Chargement du planning…" />}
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

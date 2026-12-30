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
import { Mark } from "./ui/Capsule";
import { Choice } from "./ui/Choice";
import { Empty } from "./ui/Empty";
import { Icon } from "./ui/Icon";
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
        <Choice
          legend="Semaine du cycle"
          hideLegend
          look="switch"
          className="weeks"
          name="week"
          options={weekSchema.options.map((option) => ({
            value: option,
            label: `Semaine ${option}`,
          }))}
          value={week}
          onChange={setWeek}
        />
        <button type="button" disabled={!data} onClick={() => data && exportExcel(data)}>
          <Icon name="download" />
          Exporter en Excel
        </button>
      </header>
      <div className="explain">
        <Mark size={40} />
        <p>
          <strong>La semaine type de chacun·e.</strong> Les semaines A et B se suivent toute l'année
          : chaque nouvelle semaine part de ce modèle. Cliquez sur un jour pour changer ses
          horaires.
        </p>
      </div>

      {error && <Problem title="Impossible d'afficher le planning" detail={error} onRetry={load} />}
      {!data && !error && <Loading label="Chargement du planning…" />}
      {data?.employees.length === 0 && (
        <Empty
          title="Personne à planifier pour le moment"
          detail="Ajoutez d'abord les personnes de l'équipe. Vous remplirez ensuite leurs horaires ici."
        >
          <a className="button" href="#equipe">
            <Icon name="team" />
            Aller à l'équipe
          </a>
        </Empty>
      )}
      {data && data.employees.length > 0 && (
        // Not a key: the table would lose how far it is scrolled on a phone.
        <div className={`reference-week week-${week}`}>
          <ScheduleTable
            employees={data.employees}
            schedule={data.schedule[week]}
            week={week}
            onEdit={(employee, day) => setEditing({ employee, day })}
          />
        </div>
      )}
      {data && editing && (
        <ShiftEditor
          {...editing}
          week={week}
          schedule={data.schedule[week]}
          onSave={(shifts) => save(editing.employee, editing.day, shifts)}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}

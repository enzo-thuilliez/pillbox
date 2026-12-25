import {
  type Absence,
  type AbsenceInput,
  type Employee,
  type Explanation,
  type Objective,
  objectiveSchema,
  type Rule,
  type WeekPlan,
  weekSchema,
} from "@pillbox/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import { AbsenceForm } from "./AbsenceForm";
import {
  ApiError,
  addAbsence,
  applyOption,
  askOption,
  deleteAbsence,
  explainWeek,
  getAbsences,
  getEmployees,
  getRules,
  getWeek,
  putCycle,
  undoWeek,
} from "./api";
import { Copilot } from "./Copilot";
import { addDays, currentMonday, formatLongDate } from "./dates";
import { describeAbsence } from "./events";
import { NoSchedule } from "./NoSchedule";
import { OptionCard, type OptionState } from "./OptionCard";
import { ScheduleTable } from "./ScheduleTable";

/** One dated week: who is away, what the solver proposes, what is applied. */
export function WeekScreen() {
  const [monday, setMonday] = useState(() => currentMonday());
  /** Goes up with each absence the copilot saves: the week reloads and proposes schedules. */
  const [requests, setRequests] = useState(0);

  function browse(days: number) {
    setMonday(addDays(monday, days));
    setRequests(0);
  }

  return (
    <>
      <Copilot
        onAbsence={(week) => {
          setMonday(week);
          setRequests((count) => count + 1);
        }}
      />
      <header>
        <h1>Semaine du {formatLongDate(monday)}</h1>
        <button type="button" onClick={() => browse(-7)}>
          Semaine précédente
        </button>
        <button type="button" onClick={() => browse(7)}>
          Semaine suivante
        </button>
      </header>
      {/* The key drops the options of the week one leaves. */}
      <DatedWeek key={`${monday} ${requests}`} monday={monday} proposeAtOnce={requests > 0} />
    </>
  );
}

interface Data {
  employees: Employee[];
  absences: Absence[];
  plan: WeekPlan;
}

interface Blockers {
  explanation: Explanation;
  rules: Rule[];
}

const errorMessage = (error: unknown) =>
  error instanceof ApiError && error.code === "option_outdated"
    ? "Les absences ont changé depuis cette proposition. Relancez le calcul."
    : "L'opération a échoué. Réessayez.";

function DatedWeek({ monday, proposeAtOnce }: { monday: string; proposeAtOnce: boolean }) {
  const [data, setData] = useState<Data>();
  const [cycleMissing, setCycleMissing] = useState(false);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<Partial<Record<Objective, OptionState>>>({});
  const [selected, setSelected] = useState<Objective>();
  const [blockers, setBlockers] = useState<Blockers | "loading" | "failed">();

  const load = useCallback(async () => {
    try {
      const [employees, absences, plan] = await Promise.all([
        getEmployees(),
        getAbsences(),
        getWeek(monday),
      ]);
      setCycleMissing(false);
      setData({ employees: employees.filter(({ active }) => active), absences, plan });
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "cycle_not_set") setCycleMissing(true);
      else setError("Impossible de charger la semaine. Rechargez la page pour réessayer.");
    }
  }, [monday]);

  useEffect(() => {
    load();
  }, [load]);

  function clearOptions() {
    setOptions({});
    setBlockers(undefined);
    setSelected(undefined);
  }

  /** Runs a change, then shows the week as it now is, without the options computed before. */
  async function change(action: () => Promise<unknown>) {
    setError(undefined);
    setBusy(true);
    try {
      await action();
      clearOptions();
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function propose() {
    setError(undefined);
    clearOptions();
    setBusy(true);
    setOptions({ fewest_changes: "loading", shared_changes: "loading", even_days: "loading" });
    const answers = await Promise.all(
      objectiveSchema.options.map(async (objective) => {
        const option = await askOption(monday, objective).catch((): OptionState => "failed");
        setOptions((current) => ({ ...current, [objective]: option }));
        // Shows the first schedule that arrives, without overriding a choice.
        if (typeof option === "object" && option.schedule) {
          setSelected((current) => current ?? objective);
        }
        return option;
      }),
    );
    const solved = answers.filter((answer) => typeof answer === "object");
    if (solved.length > 0 && solved.every(({ schedule }) => !schedule)) await explain();
    setBusy(false);
  }

  const mustPropose = useRef(proposeAtOnce);
  useEffect(() => {
    if (!mustPropose.current || !data || busy) return;
    mustPropose.current = false;
    propose();
  });

  async function explain() {
    setBlockers("loading");
    try {
      const [explanation, rules] = await Promise.all([explainWeek(monday), getRules()]);
      setBlockers({ explanation, rules });
    } catch {
      setBlockers("failed");
    }
  }

  if (cycleMissing) {
    return (
      <section className="panel">
        <h2>Cette semaine est-elle une semaine A ou B ?</h2>
        <p>À indiquer une seule fois : les autres semaines s'en déduisent.</p>
        {error && <p role="alert">{error}</p>}
        <div className="row">
          {weekSchema.options.map((week) => (
            <button
              key={week}
              type="button"
              disabled={busy}
              onClick={() =>
                change(() =>
                  putCycle({ week_a_monday: week === "A" ? monday : addDays(monday, 7) }),
                )
              }
            >
              Semaine {week}
            </button>
          ))}
        </div>
      </section>
    );
  }
  if (!data) return error ? <p role="alert">{error}</p> : <p>Chargement de la semaine…</p>;

  const { employees, plan } = data;
  const nameOf = (id: string) => employees.find((employee) => employee.id === id)?.name;
  const absences = data.absences.filter(
    ({ employee_id, start_date, end_date }) =>
      nameOf(employee_id) && start_date <= addDays(monday, 5) && end_date >= monday,
  );
  const choice = selected && options[selected];
  const proposed = typeof choice === "object" ? choice.schedule : null;

  return (
    <>
      <section className="panel">
        <p>
          <strong>Semaine {plan.week}</strong>
          {plan.applied && ", planning modifié pour cette semaine"}
        </p>
        <h2>Absences</h2>
        {absences.length === 0 ? (
          <p>Personne n'est absent cette semaine.</p>
        ) : (
          <ul>
            {absences.map((absence) => (
              <li key={absence.id}>
                {describeAbsence(absence, nameOf(absence.employee_id))}
                <button
                  type="button"
                  aria-label={`Supprimer l'absence de ${nameOf(absence.employee_id)}`}
                  disabled={busy}
                  onClick={() => change(() => deleteAbsence(absence.id))}
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <button
            type="button"
            disabled={busy || employees.length === 0}
            onClick={() => setAdding(true)}
          >
            Ajouter une absence
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || employees.length === 0}
            onClick={propose}
          >
            Proposer des plannings
          </button>
          {plan.applied && (
            <button type="button" disabled={busy} onClick={() => change(() => undoWeek(monday))}>
              Annuler la dernière modification
            </button>
          )}
        </div>
      </section>

      {error && <p role="alert">{error}</p>}

      {Object.keys(options).length > 0 && (
        <section className="options" aria-label="Propositions">
          {objectiveSchema.options.map((objective) => (
            <OptionCard
              key={objective}
              objective={objective}
              option={options[objective] ?? "loading"}
              plan={plan}
              selected={selected === objective}
              busy={busy}
              onSelect={() => setSelected(objective)}
              onApply={() => change(() => applyOption(monday, objective))}
            />
          ))}
        </section>
      )}

      {blockers === "loading" && <p role="status">Recherche de ce qui bloque…</p>}
      {blockers === "failed" && (
        <p role="alert">Impossible de dire ce qui bloque. Relancez le calcul dans une minute.</p>
      )}
      {typeof blockers === "object" && <NoSchedule {...blockers} nameOf={nameOf} />}

      {employees.length === 0 ? (
        <p>Aucun employé actif pour le moment.</p>
      ) : (
        <ScheduleTable
          employees={employees}
          schedule={proposed ?? plan.schedule}
          before={proposed ? plan.schedule : undefined}
          week={plan.week}
          monday={monday}
          absentDays={plan.absent_days}
        />
      )}
      {adding && (
        <AbsenceForm
          employees={employees}
          date={monday}
          onSave={async (absence: AbsenceInput) => {
            await addAbsence(absence);
            setAdding(false);
            clearOptions();
            await load();
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

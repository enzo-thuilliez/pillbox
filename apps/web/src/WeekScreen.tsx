import {
  type Absence,
  daySchema,
  type Employee,
  type Explanation,
  holidayOn,
  type Objective,
  objectiveSchema,
  type Peak,
  type Rule,
  type Swap,
  type WeekPlan,
  weekSchema,
} from "@pillbox/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AbsenceForm } from "./AbsenceForm";
import {
  ApiError,
  acceptHours,
  addAbsence,
  addPeak,
  addSwap,
  applyOption,
  askOption,
  deleteAbsence,
  deleteHours,
  deletePeak,
  deleteSwap,
  explainWeek,
  getAbsences,
  getEmployees,
  getPeaks,
  getRules,
  getSwaps,
  getWeek,
  putCycle,
  putDayStatus,
  undoWeek,
} from "./api";
import { ClosureForm } from "./ClosureForm";
import { Copilot } from "./Copilot";
import { addDays, currentMonday, formatLongDate, formatShortDate } from "./dates";
import { isDemo } from "./demo";
import { describeAbsence, describePeak, describeSwap } from "./events";
import { failureDetail, reportFailure } from "./failures";
import { HOLIDAY_LABELS, OBJECTIVE_LABELS } from "./labels";
import { formatExtra, NoSchedule } from "./NoSchedule";
import { OptionCard, type OptionState } from "./OptionCard";
import { PeakForm } from "./PeakForm";
import { ScheduleTable } from "./ScheduleTable";
import { SwapForm } from "./SwapForm";
import { useSolverStatus, wakeSolver } from "./solverStatus";
import { Problem } from "./ui/Problem";
import { toast } from "./ui/toast";
import { Loading, Sign, type Step } from "./ui/Waiting";

/** One dated week: who is away, what the solver proposes, what is applied. */
export function WeekScreen() {
  const [monday, setMonday] = useState(() => currentMonday());
  /** Goes up with each request the copilot saves: the week reloads and proposes schedules. */
  const [requests, setRequests] = useState(0);

  function browse(days: number) {
    setMonday(addDays(monday, days));
    setRequests(0);
  }

  return (
    <>
      {/* The demo has no LLM. */}
      {!isDemo() && (
        <Copilot
          onSaved={(week) => {
            setMonday(week);
            setRequests((count) => count + 1);
          }}
        />
      )}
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
  peaks: Peak[];
  swaps: Swap[];
  plan: WeekPlan;
}

interface Blockers {
  explanation: Explanation;
  rules: Rule[];
}

/** What the user reads once a change is made, or could not be. */
interface Outcome {
  done: string;
  failed: string;
  /** Puts back what was just removed. */
  undo?: () => Promise<unknown>;
}

/** What the solver never gives up on, to read while it works. */
const FACTS = [
  "Un·e pharmacien·ne est là à chaque heure d'ouverture.",
  "Les heures de chaque contrat sont respectées.",
  "Une personne absente n'est jamais planifiée.",
  "Une vacation dure au moins deux heures.",
  "Toutes les règles obligatoires sont suivies.",
];

function stepOf(objective: Objective, option: OptionState | undefined, asleep: boolean): Step {
  const state =
    option === "loading"
      ? asleep
        ? "waiting"
        : "running"
      : option === "failed"
        ? "failed"
        : "done";
  return { label: OBJECTIVE_LABELS[objective], state };
}

/** What to send to create an item again. */
function withoutId<Item extends { id: string }>({ id: _, ...rest }: Item) {
  return rest;
}

function DatedWeek({ monday, proposeAtOnce }: { monday: string; proposeAtOnce: boolean }) {
  const [data, setData] = useState<Data>();
  const [cycleMissing, setCycleMissing] = useState(false);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState<"absence" | "peak" | "swap" | "closure">();
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<Partial<Record<Objective, OptionState>>>({});
  const [rules, setRules] = useState<Rule[]>([]);
  const [selected, setSelected] = useState<Objective>();
  const solver = useSolverStatus();
  const [blockers, setBlockers] = useState<Blockers | "loading" | "failed">();

  const load = useCallback(async () => {
    try {
      const [employees, absences, peaks, swaps, plan] = await Promise.all([
        getEmployees(),
        getAbsences(),
        getPeaks(),
        getSwaps(),
        getWeek(monday),
      ]);
      setCycleMissing(false);
      setError(undefined);
      setData({
        employees: employees.filter(({ active }) => active),
        absences,
        peaks,
        swaps,
        plan,
      });
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "cycle_not_set") setCycleMissing(true);
      else setError(failureDetail(cause));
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

  /**
   * Runs a change, then shows the week as it now is, without the options computed before. Tells
   * whether it worked.
   */
  async function change(action: () => Promise<unknown>, { done, failed, undo }: Outcome) {
    setBusy(true);
    try {
      await action();
      clearOptions();
      await load();
      toast.done({
        title: done,
        action: undo && {
          label: "Annuler",
          run: () => change(undo, { done: "C'est annulé.", failed: "L'annulation a échoué." }),
        },
      });
      return true;
    } catch (cause) {
      reportFailure(failed, cause);
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** For the forms, which show their own errors. */
  async function add(saving: Promise<unknown>, done: string) {
    await saving;
    setAdding(undefined);
    clearOptions();
    await load();
    toast.done({ title: done, detail: "Demandez des propositions pour adapter le planning." });
  }

  async function propose() {
    clearOptions();
    setBusy(true);
    // Without them the cards still say how many preferences are not met.
    getRules()
      .then(setRules)
      .catch(() => setRules([]));
    // Tells apart a solver that sleeps from one that computes.
    wakeSolver();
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

  async function acceptAndPropose({ hours }: Explanation) {
    const accepted = await change(() => acceptHours(monday, hours), {
      done: "Les heures sont acceptées pour cette semaine.",
      failed: "Les heures n'ont pas été acceptées.",
    });
    if (accepted) await propose();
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

  /** Prints the schedule in force, not the option on display. */
  function print() {
    flushSync(() => setSelected(undefined));
    window.print();
  }

  async function exportExcel({ employees, plan }: Data) {
    try {
      // Loaded on demand: most visits do not export.
      const { downloadWeek } = await import("./excel");
      await downloadWeek(employees, plan);
      toast.done("Le fichier Excel est téléchargé.");
    } catch (cause) {
      reportFailure("Le fichier Excel n'a pas pu être créé.", cause);
    }
  }

  if (cycleMissing) {
    return (
      <section className="panel">
        <h2>Cette semaine est-elle une semaine A ou B ?</h2>
        <p>À indiquer une seule fois : les autres semaines s'en déduisent.</p>
        <div className="row">
          {weekSchema.options.map((week) => (
            <button
              key={week}
              type="button"
              disabled={busy}
              onClick={() =>
                change(
                  () => putCycle({ week_a_monday: week === "A" ? monday : addDays(monday, 7) }),
                  {
                    done: `C'est noté : une semaine ${week}.`,
                    failed: "Le choix n'est pas enregistré.",
                  },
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
  if (error) {
    return <Problem title="Impossible d'afficher la semaine" detail={error} onRetry={load} />;
  }
  if (!data) return <Loading label="Chargement de la semaine…" />;

  const { employees, plan } = data;
  const nameOf = (id: string) => employees.find((employee) => employee.id === id)?.name;
  const absences = data.absences.filter(
    ({ employee_id, start_date, end_date }) =>
      nameOf(employee_id) && start_date <= addDays(monday, 5) && end_date >= monday,
  );
  const inWeek = (date: string) => date >= monday && date <= addDays(monday, 5);
  const peaks = data.peaks.filter(({ date }) => inWeek(date));
  const swaps = data.swaps.filter(
    (swap) =>
      nameOf(swap.employee_id) &&
      nameOf(swap.other_employee_id) &&
      (inWeek(swap.date) || inWeek(swap.other_date)),
  );
  // Closed days, and the public holidays the user opened.
  const specialDays = daySchema.options.flatMap((day, index) => {
    const date = addDays(monday, index);
    const holiday = holidayOn(date);
    const closed = plan.closed_days.includes(day);
    return closed || holiday ? { day, date, holiday, closed } : [];
  });
  const extra = Object.entries(plan.extra_hours).filter(([id]) => nameOf(id));
  // Packers have fixed hours: the solver does not place them.
  const swappable = employees.filter(({ role }) => role !== "packer");
  const choice = selected && options[selected];
  const proposed = typeof choice === "object" ? choice.schedule : null;

  return (
    <>
      <section className="panel">
        <p>
          <strong>Semaine {plan.week}</strong>
          {plan.applied && ", planning modifié pour cette semaine"}
        </p>
        {specialDays.length > 0 && (
          <>
            <h2>Jours fériés et fermetures</h2>
            <ul>
              {specialDays.map(({ day, date, holiday, closed }) => (
                <li key={day}>
                  {formatShortDate(date)}
                  {holiday && `, ${HOLIDAY_LABELS[holiday]}`} : {closed ? "fermé" : "ouvert"}
                  <button
                    type="button"
                    aria-label={`${closed ? "Ouvrir" : "Fermer"} le ${formatShortDate(date)}`}
                    disabled={busy}
                    onClick={() =>
                      change(() => putDayStatus(monday, day, !closed), {
                        done: `Le ${formatShortDate(date)} est ${closed ? "ouvert" : "fermé"}.`,
                        failed: "Le jour n'a pas changé.",
                        undo: () => putDayStatus(monday, day, closed),
                      })
                    }
                  >
                    {closed ? "Ouvrir" : "Fermer"}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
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
                  onClick={() =>
                    change(() => deleteAbsence(absence.id), {
                      done: `L'absence de ${nameOf(absence.employee_id)} est supprimée.`,
                      failed: "L'absence n'est pas supprimée.",
                      undo: () => addAbsence(withoutId(absence)),
                    })
                  }
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
        )}
        {peaks.length > 0 && (
          <>
            <h2>Renforts</h2>
            <ul>
              {peaks.map((peak) => (
                <li key={peak.id}>
                  {describePeak(peak)}
                  <button
                    type="button"
                    aria-label={`Supprimer le renfort ${describePeak(peak)}`}
                    disabled={busy}
                    onClick={() =>
                      change(() => deletePeak(peak.id), {
                        done: "Le renfort est supprimé.",
                        failed: "Le renfort n'est pas supprimé.",
                        undo: () => addPeak(withoutId(peak)),
                      })
                    }
                  >
                    Supprimer
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {extra.length > 0 && (
          <>
            <h2>Heures acceptées cette semaine</h2>
            <ul>
              {extra.map(([id, hours]) => (
                <li key={id}>
                  {nameOf(id)} : {formatExtra(hours)}
                  <button
                    type="button"
                    aria-label={`Supprimer les heures acceptées de ${nameOf(id)}`}
                    disabled={busy}
                    onClick={() =>
                      change(() => deleteHours(monday, id), {
                        done: `Les heures acceptées de ${nameOf(id)} sont supprimées.`,
                        failed: "Les heures ne sont pas supprimées.",
                      })
                    }
                  >
                    Supprimer
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {swaps.length > 0 && (
          <>
            <h2>Échanges</h2>
            <ul>
              {swaps.map((swap) => (
                <li key={swap.id}>
                  {describeSwap(swap, nameOf)}
                  <button
                    type="button"
                    aria-label={`Supprimer l'échange ${describeSwap(swap, nameOf)}`}
                    disabled={busy}
                    onClick={() =>
                      change(() => deleteSwap(swap.id), {
                        done: "L'échange est supprimé.",
                        failed: "L'échange n'est pas supprimé.",
                        undo: () => addSwap(withoutId(swap)),
                      })
                    }
                  >
                    Supprimer
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="row">
          <button
            type="button"
            disabled={busy || employees.length === 0}
            onClick={() => setAdding("absence")}
          >
            Ajouter une absence
          </button>
          <button
            type="button"
            disabled={busy || employees.length === 0}
            onClick={() => setAdding("peak")}
          >
            Ajouter un renfort
          </button>
          <button
            type="button"
            disabled={busy || swappable.length < 2}
            onClick={() => setAdding("swap")}
          >
            Ajouter un échange
          </button>
          <button
            type="button"
            disabled={busy || plan.closed_days.length === daySchema.options.length}
            onClick={() => setAdding("closure")}
          >
            Fermer un jour
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || employees.length === 0}
            onClick={propose}
          >
            Proposer des plannings
          </button>
          <button type="button" disabled={busy || employees.length === 0} onClick={print}>
            Imprimer
          </button>
          <button
            type="button"
            disabled={busy || employees.length === 0}
            onClick={() => exportExcel(data)}
          >
            Exporter en Excel
          </button>
          {plan.applied && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                change(() => undoWeek(monday), {
                  done: "Le planning précédent est de retour.",
                  failed: "Le planning n'a pas changé.",
                })
              }
            >
              Annuler la dernière modification
            </button>
          )}
        </div>
      </section>

      {Object.values(options).includes("loading") && (
        <Sign
          title="Trois plannings en préparation"
          detail={
            solver === "waking"
              ? "Le service de calcul se réveille après une pause : cela peut prendre une à deux minutes. Le calcul suit aussitôt."
              : "Cela prend souvent moins d'une minute. Les premières propositions prêtes s'affichent sans attendre les autres."
          }
          steps={objectiveSchema.options.map((objective) =>
            stepOf(objective, options[objective], solver === "waking"),
          )}
          facts={FACTS}
        />
      )}

      {Object.keys(options).length > 0 && (
        <section className="options" aria-label="Propositions">
          {objectiveSchema.options.map((objective) => (
            <OptionCard
              key={objective}
              objective={objective}
              option={options[objective] ?? "loading"}
              plan={plan}
              rules={rules}
              nameOf={nameOf}
              selected={selected === objective}
              busy={busy}
              onSelect={() => setSelected(objective)}
              onApply={() =>
                change(() => applyOption(monday, objective), {
                  done: "Le planning de la semaine est à jour.",
                  failed: "Le planning n'est pas appliqué.",
                  undo: () => undoWeek(monday),
                })
              }
            />
          ))}
        </section>
      )}

      {blockers === "loading" && (
        <Sign
          title="Aucun planning possible : recherche de ce qui bloque"
          detail="Le calcul cherche le plus petit changement qui débloquerait la semaine. Cela prend jusqu'à une minute."
          steps={[{ label: "Recherche de la cause", state: "running" }]}
          facts={FACTS}
        />
      )}
      {blockers === "failed" && (
        <p role="alert">Impossible de dire ce qui bloque. Relancez le calcul dans une minute.</p>
      )}
      {typeof blockers === "object" && (
        <NoSchedule
          {...blockers}
          nameOf={nameOf}
          busy={busy}
          onAcceptHours={() => acceptAndPropose(blockers.explanation)}
        />
      )}

      {employees.length === 0 ? (
        <p>Aucun employé actif pour le moment.</p>
      ) : (
        <ScheduleTable
          employees={employees}
          schedule={proposed ?? plan.schedule}
          before={proposed ? plan.schedule : undefined}
          week={plan.week}
          monday={monday}
          closedDays={plan.closed_days}
          absentDays={plan.absent_days}
          absentHours={plan.absent_hours}
          extraHours={plan.extra_hours}
        />
      )}
      {adding === "absence" && (
        <AbsenceForm
          employees={employees}
          date={monday}
          onSave={(absence) => add(addAbsence(absence), "L'absence est enregistrée.")}
          onClose={() => setAdding(undefined)}
        />
      )}
      {adding === "peak" && (
        <PeakForm
          date={monday}
          onSave={(peak) => add(addPeak(peak), "Le renfort est enregistré.")}
          onClose={() => setAdding(undefined)}
        />
      )}
      {adding === "closure" && (
        <ClosureForm
          monday={monday}
          closedDays={plan.closed_days}
          onSave={(day) => add(putDayStatus(monday, day, true), "Le jour est fermé.")}
          onClose={() => setAdding(undefined)}
        />
      )}
      {adding === "swap" && (
        <SwapForm
          employees={swappable}
          date={monday}
          onSave={(swap) => add(addSwap(swap), "L'échange est enregistré.")}
          onClose={() => setAdding(undefined)}
        />
      )}
    </>
  );
}

import {
  type Absence,
  daySchema,
  type Employee,
  type Explanation,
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
import { addDays, currentMonday, formatLongDate } from "./dates";
import { isDemo } from "./demo";
import { failureDetail, reportFailure } from "./failures";
import { OBJECTIVE_LABELS } from "./labels";
import { NoSchedule } from "./NoSchedule";
import { OptionCard, type OptionState } from "./OptionCard";
import { PeakForm } from "./PeakForm";
import { ScheduleTable } from "./ScheduleTable";
import { SwapForm } from "./SwapForm";
import { countChanges } from "./shifts";
import { useSolverStatus, wakeSolver } from "./solverStatus";
import { Mark } from "./ui/Capsule";
import { Icon } from "./ui/Icon";
import { Problem } from "./ui/Problem";
import { toast } from "./ui/toast";
import { Loading, Sign, type Step } from "./ui/Waiting";
import { flashWall } from "./ui/wall";
import { type Adding, type Outcome, WeekEvents } from "./WeekEvents";

/** One dated week: who is away, what the solver proposes, what is applied. */
export function WeekScreen() {
  const [monday, setMonday] = useState(() => currentMonday());
  /** Goes up with each request the copilot saves: the week reloads and proposes schedules. */
  const [requests, setRequests] = useState(0);

  function show(week: string) {
    setMonday(week);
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
      <header className="week-header">
        <h1>Semaine du {formatLongDate(monday)}</h1>
        {monday !== currentMonday() && (
          <button type="button" className="quiet" onClick={() => show(currentMonday())}>
            Cette semaine
          </button>
        )}
        <div className="pager">
          <button
            type="button"
            className="quiet icon-only"
            aria-label="Semaine précédente"
            onClick={() => show(addDays(monday, -7))}
          >
            <Icon name="left" />
          </button>
          <button
            type="button"
            className="quiet icon-only"
            aria-label="Semaine suivante"
            onClick={() => show(addDays(monday, 7))}
          >
            <Icon name="right" />
          </button>
        </div>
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

const STEPS = ["Signaler", "Comparer", "Appliquer"];

/** Where the user is, as capsules that fill up. `current` past the last one: all done. */
function Steps({ current }: { current: number }) {
  return (
    <ol className="steps" aria-label="Étapes">
      {STEPS.map((step, index) => (
        <li
          key={step}
          className={index < current ? "past" : undefined}
          aria-current={index === current ? "step" : undefined}
        >
          <span aria-hidden="true">
            {index < current ? <Icon name="check" size={16} /> : index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}

function DatedWeek({ monday, proposeAtOnce }: { monday: string; proposeAtOnce: boolean }) {
  const [data, setData] = useState<Data>();
  const [cycleMissing, setCycleMissing] = useState(false);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState<Adding>();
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
  // Packers have fixed hours: the solver does not place them.
  const swappable = employees.filter(({ role }) => role !== "packer");
  const choice = selected && options[selected];
  const proposed = typeof choice === "object" ? choice.schedule : null;
  const sameAsNow = proposed && countChanges(plan.schedule, proposed, plan.absent_days).days === 0;

  return (
    <>
      <section className="panel brief" aria-label="La semaine en bref">
        <div className="brief-head">
          <p>
            <strong className="week-badge">Semaine {plan.week}</strong>
            {plan.applied && (
              <span className="badge mandatory">planning modifié pour cette semaine</span>
            )}
          </p>
          <Steps current={Object.keys(options).length > 0 ? 1 : plan.applied ? 3 : 0} />
        </div>
        <WeekEvents
          {...data}
          monday={monday}
          busy={busy}
          canAdd={{
            absence: employees.length > 0,
            peak: employees.length > 0,
            swap: swappable.length > 1,
            closure: plan.closed_days.length < daySchema.options.length,
          }}
          onAdd={setAdding}
          onChange={change}
        />
        <div className="propose">
          <button
            type="button"
            className="primary"
            disabled={busy || employees.length === 0}
            onClick={propose}
          >
            <Icon name="spark" size={20} />
            Proposer des plannings
          </button>
          <p className="hint">Trois plannings à comparer. Rien ne change avant votre choix.</p>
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
              employees={employees}
              rules={rules}
              nameOf={nameOf}
              selected={selected === objective}
              busy={busy}
              onSelect={() => setSelected(objective)}
              onApply={() =>
                change(() => applyOption(monday, objective).then(flashWall), {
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
        <section className="panel empty-state">
          <Mark size={72} />
          <h2>Le pilulier est vide</h2>
          <p>Aucun employé actif pour le moment. Commencez par ajouter votre équipe.</p>
          <a className="button primary" href="#equipe">
            Ajouter l'équipe
          </a>
        </section>
      ) : (
        <section aria-label="Planning">
          <div className={proposed ? "plan-head preview" : "plan-head"}>
            <div>
              <h2>
                {proposed && selected ? `Aperçu : ${OBJECTIVE_LABELS[selected]}` : "Planning"}
              </h2>
              <p className="hint">
                {proposed
                  ? sameAsNow
                    ? "Identique au planning actuel : il convient déjà."
                    : "En rose, ce qui changerait. Rien n'est encore appliqué."
                  : plan.applied
                    ? "Le planning choisi pour cette semaine."
                    : "Le planning de référence, sans les absences."}
              </p>
            </div>
            <div className="row">
              {proposed && (
                <button type="button" className="small" onClick={() => setSelected(undefined)}>
                  Revenir au planning actuel
                </button>
              )}
              {plan.applied && (
                <button
                  type="button"
                  className="small"
                  disabled={busy}
                  onClick={() =>
                    change(() => undoWeek(monday), {
                      done: "Le planning précédent est de retour.",
                      failed: "Le planning n'a pas changé.",
                    })
                  }
                >
                  <Icon name="undo" size={18} />
                  Annuler la dernière modification
                </button>
              )}
              <button type="button" className="small" disabled={busy} onClick={print}>
                <Icon name="print" size={18} />
                Imprimer
              </button>
              <button
                type="button"
                className="small"
                disabled={busy}
                onClick={() => exportExcel(data)}
              >
                <Icon name="download" size={18} />
                Exporter en Excel
              </button>
            </div>
          </div>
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
        </section>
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

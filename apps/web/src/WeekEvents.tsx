import {
  type Absence,
  daySchema,
  type Employee,
  holidayOn,
  type Peak,
  type Swap,
  type WeekPlan,
} from "@pillbox/schema";
import {
  addAbsence,
  addPeak,
  addSwap,
  deleteAbsence,
  deleteHours,
  deletePeak,
  deleteSwap,
  putDayStatus,
} from "./api";
import { addDays, formatShortDate } from "./dates";
import { describeAbsence, describePeak, describeSwap } from "./events";
import { HOLIDAY_LABELS } from "./labels";
import { formatExtra } from "./NoSchedule";
import { Icon, type IconName } from "./ui/Icon";

export type Adding = "absence" | "peak" | "swap" | "closure";

/** What the user reads once a change is made, or could not be. */
export interface Outcome {
  done: string;
  failed: string;
  /** Puts back what was just removed. */
  undo?: () => Promise<unknown>;
}

interface Props {
  monday: string;
  employees: Employee[];
  absences: Absence[];
  peaks: Peak[];
  swaps: Swap[];
  plan: WeekPlan;
  busy: boolean;
  /** Which kinds make sense now. */
  canAdd: Record<Adding, boolean>;
  onAdd: (kind: Adding) => void;
  onChange: (action: () => Promise<unknown>, outcome: Outcome) => void;
}

const KINDS: Record<Adding, { icon: IconName; label: string; short: string }> = {
  absence: { icon: "away", label: "Ajouter une absence", short: "Absence" },
  peak: { icon: "peak", label: "Ajouter un renfort", short: "Renfort" },
  swap: { icon: "swap", label: "Ajouter un échange", short: "Échange" },
  closure: { icon: "closed", label: "Fermer un jour", short: "Fermeture" },
};

/** What to send to create an item again. */
function withoutId<Item extends { id: string }>({ id: _, ...rest }: Item) {
  return rest;
}

/** What makes this week different from the usual one, and the one place to add to it. */
export function WeekEvents(props: Props) {
  const { monday, employees, plan, busy, canAdd, onAdd, onChange } = props;
  const nameOf = (id: string) => employees.find((employee) => employee.id === id)?.name;
  const last = addDays(monday, 5);
  const inWeek = (date: string) => date >= monday && date <= last;

  const cards: CardProps[] = [
    // Closed days, and the public holidays the user opened.
    ...daySchema.options.flatMap((day, index): CardProps[] => {
      const date = addDays(monday, index);
      const holiday = holidayOn(date);
      const closed = plan.closed_days.includes(day);
      if (!closed && !holiday) return [];
      const shown = formatShortDate(date);
      return [
        {
          id: day,
          kind: "closed",
          title: holiday ? HOLIDAY_LABELS[holiday] : "Fermeture",
          text: `${shown} : ${closed ? "fermé" : "ouvert"}`,
          action: closed ? "Ouvrir" : "Fermer",
          label: `${closed ? "Ouvrir" : "Fermer"} le ${shown}`,
          run: () =>
            onChange(() => putDayStatus(monday, day, !closed), {
              done: `Le ${shown} est ${closed ? "ouvert" : "fermé"}.`,
              failed: "Le jour n'a pas changé.",
              undo: () => putDayStatus(monday, day, closed),
            }),
        },
      ];
    }),
    ...props.absences
      .filter(
        ({ employee_id, start_date, end_date }) =>
          nameOf(employee_id) && start_date <= last && end_date >= monday,
      )
      .map((absence): CardProps => {
        const name = nameOf(absence.employee_id);
        return {
          id: absence.id,
          kind: "away",
          title: "Absence",
          text: describeAbsence(absence, name),
          label: `Supprimer l'absence de ${name}`,
          run: () =>
            onChange(() => deleteAbsence(absence.id), {
              done: `L'absence de ${name} est supprimée.`,
              failed: "L'absence n'est pas supprimée.",
              undo: () => addAbsence(withoutId(absence)),
            }),
        };
      }),
    ...props.peaks
      .filter(({ date }) => inWeek(date))
      .map((peak): CardProps => {
        const text = describePeak(peak);
        return {
          id: peak.id,
          kind: "peak",
          title: "Renfort",
          text,
          label: `Supprimer le renfort ${text}`,
          run: () =>
            onChange(() => deletePeak(peak.id), {
              done: "Le renfort est supprimé.",
              failed: "Le renfort n'est pas supprimé.",
              undo: () => addPeak(withoutId(peak)),
            }),
        };
      }),
    ...props.swaps
      .filter(
        (swap) =>
          nameOf(swap.employee_id) &&
          nameOf(swap.other_employee_id) &&
          (inWeek(swap.date) || inWeek(swap.other_date)),
      )
      .map((swap): CardProps => {
        const text = describeSwap(swap, nameOf);
        return {
          id: swap.id,
          kind: "swap",
          title: "Échange",
          text,
          label: `Supprimer l'échange ${text}`,
          run: () =>
            onChange(() => deleteSwap(swap.id), {
              done: "L'échange est supprimé.",
              failed: "L'échange n'est pas supprimé.",
              undo: () => addSwap(withoutId(swap)),
            }),
        };
      }),
    ...Object.entries(plan.extra_hours)
      .filter(([id]) => nameOf(id))
      .map(
        ([id, hours]): CardProps => ({
          id: `hours ${id}`,
          kind: "plus",
          title: "Heures acceptées",
          text: `${nameOf(id)} : ${formatExtra(hours)}`,
          label: `Supprimer les heures acceptées de ${nameOf(id)}`,
          run: () =>
            onChange(() => deleteHours(monday, id), {
              done: `Les heures acceptées de ${nameOf(id)} sont supprimées.`,
              failed: "Les heures ne sont pas supprimées.",
            }),
        }),
      ),
  ];

  return (
    <div className="events">
      {cards.length > 0 && (
        <ul className="event-cards" aria-label="Changements de la semaine">
          {cards.map((card) => (
            <Card key={card.id} {...card} busy={busy} />
          ))}
        </ul>
      )}
      {!cards.some(({ kind }) => kind === "away") && (
        <p className="hint">Personne n'est absent cette semaine.</p>
      )}
      <fieldset className="add" disabled={busy}>
        <legend>Signaler un changement</legend>
        {(Object.keys(KINDS) as Adding[]).map((kind) => (
          <button
            key={kind}
            type="button"
            className={`add-${kind}`}
            aria-label={KINDS[kind].label}
            disabled={!canAdd[kind]}
            onClick={() => onAdd(kind)}
          >
            <Icon name={KINDS[kind].icon} size={20} />
            {KINDS[kind].short}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

interface CardProps {
  id: string;
  kind: IconName;
  title: string;
  text: string;
  /** Written on the button; without it, a bin. */
  action?: string;
  label: string;
  run: () => void;
}

function Card({ kind, title, text, action, label, run, busy }: CardProps & { busy: boolean }) {
  return (
    <li className={`event ${kind}`}>
      <span className="event-icon" aria-hidden="true">
        <Icon name={kind} size={20} />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
      <button
        type="button"
        className={action ? "small" : "quiet icon-only"}
        aria-label={label}
        disabled={busy}
        onClick={run}
      >
        {action ?? <Icon name="trash" size={18} />}
      </button>
    </li>
  );
}

import {
  type Day,
  daySchema,
  dayShiftsSchema,
  type Employee,
  type Shift,
  type Week,
  type WeekSchedule,
} from "@pillbox/schema";
import { useId, useState } from "react";
import { FormDialog } from "./FormDialog";
import { DAY_LABELS } from "./labels";
import {
  contractHours,
  formatHours,
  formatShifts,
  formatTime,
  sameShifts,
  splitDay,
  TIMES,
  weekHours,
} from "./shifts";
import { Avatar } from "./ui/Capsule";
import { Icon } from "./ui/Icon";

type Draft = [Shift | undefined, Shift | undefined];

const HALVES = ["Matin", "Après-midi"] as const;
const MORNING: Shift = { start: "08:30", end: "12:30" };
const LAST = TIMES.length - 1;

/** 14:00 to 18:00, or later when the morning ends late: an hour of break, then at least two. */
function afternoonAfter(morning: Shift | undefined): Shift {
  const place = (time: string, steps: number) => TIMES[Math.min(TIMES.indexOf(time) + steps, LAST)];
  const start = [place(morning?.end ?? "", 2) ?? "", "14:00"].sort()[1] as string;
  const end = [place(start, 4) ?? "", "18:00"].sort()[1] as string;
  return { start, end };
}

const toShifts = (draft: Draft) => draft.filter((shift) => shift !== undefined);

function findProblem([morning, afternoon]: Draft): string | undefined {
  if (morning && morning.end <= morning.start) return "Le matin doit finir après son début.";
  if (afternoon && afternoon.end <= afternoon.start) {
    return "L'après-midi doit finir après son début.";
  }
  if (morning && afternoon && afternoon.start <= morning.end) {
    return `Il faut une pause entre les deux : l'après-midi doit commencer après ${formatTime(morning.end)}, la fin du matin.`;
  }
}

interface Props {
  employee: Employee;
  day: Day;
  week: Week;
  /** The reference week being edited. */
  schedule: WeekSchedule;
  onSave: (shifts: Shift[]) => Promise<void>;
  onClose: () => void;
}

/** One day of the reference: a compartment for the morning, one for the afternoon. */
export function ShiftEditor({ employee, day, week, schedule, onSave, onClose }: Props) {
  const days = schedule[employee.id] ?? {};
  const [draft, setDraft] = useState<Draft>(() => splitDay(days[day]));
  const shifts = toShifts(draft);
  const problem = findProblem(draft);

  const change = (half: number, shift: Shift | undefined) =>
    setDraft(([morning, afternoon]) => (half === 0 ? [shift, afternoon] : [morning, shift]));

  async function submit() {
    if (problem) return problem;
    if (!dayShiftsSchema.safeParse(shifts).success) return "Vérifiez les heures de la journée.";
    await onSave(shifts);
  }

  const others = daySchema.options.filter(
    (other) => other !== day && days[other]?.length && !sameShifts(days[other], shifts),
  );
  const inWeek = weekHours({ [employee.id]: { ...days, [day]: shifts } }, employee.id);

  return (
    <FormDialog
      title={`${employee.name}, ${DAY_LABELS[day].toLowerCase()} (semaine ${week})`}
      icon={<Avatar name={employee.name} role={employee.role} />}
      detail={`Ces horaires reviennent à chaque semaine ${week}.`}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className={`day-editor ${employee.role}`}>
        <Ruler shifts={problem ? [] : shifts} />
        <div className="day-halves">
          {HALVES.map((label, half) => (
            <Half
              key={label}
              label={label}
              shift={draft[half]}
              onAdd={() => change(half, half === 0 ? MORNING : afternoonAfter(draft[0]))}
              onChange={(shift) => change(half, shift)}
            />
          ))}
        </div>
        <p className="day-total" aria-live="polite">
          <span>
            Journée <strong>{problem ? "à corriger" : hoursOf(shifts)}</strong>
          </span>
          {!problem && (
            <span>
              Semaine {week}{" "}
              <strong>
                {formatHours(inWeek)} sur {formatHours(contractHours(employee, week))}
              </strong>
            </span>
          )}
        </p>
        <fieldset className="choice quick">
          <legend>Aller plus vite</legend>
          <div className="choice-options">
            {shifts.length > 0 && (
              <button
                type="button"
                className="small"
                onClick={() => setDraft([undefined, undefined])}
              >
                Jour de repos
              </button>
            )}
            {others.map((other) => {
              const hours = formatShifts(days[other] ?? []);
              return (
                <button
                  key={other}
                  type="button"
                  className="small"
                  title={hours}
                  aria-label={`Comme ${DAY_LABELS[other].toLowerCase()} : ${hours}`}
                  onClick={() => setDraft(splitDay(days[other]))}
                >
                  Comme {DAY_LABELS[other].toLowerCase()}
                </button>
              );
            })}
            {shifts.length === 0 && others.length === 0 && (
              <p className="hint">Rien à copier : les autres jours de la semaine sont vides.</p>
            )}
          </div>
        </fieldset>
      </div>
    </FormDialog>
  );
}

const hoursOf = (shifts: Shift[]) =>
  shifts.length === 0 ? "repos" : formatHours(weekHours({ day: { monday: shifts } }, "day"));

/** The day from 7:00 to 21:00, with its shifts as capsules at their real length. */
function Ruler({ shifts }: { shifts: Shift[] }) {
  const at = (time: string) => `${(TIMES.indexOf(time) / LAST) * 100}%`;
  return (
    <div className="ruler" aria-hidden="true">
      <div>
        {shifts.map(({ start, end }, index) => (
          <i
            // biome-ignore lint/suspicious/noArrayIndexKey: shifts have no identity but their position
            key={index}
            style={{ left: at(start), right: `calc(100% - ${at(end)})` }}
          />
        ))}
      </div>
      <p>
        {["08:00", "12:00", "16:00", "20:00"].map((time) => (
          <span key={time} style={{ left: at(time) }}>
            {formatTime(time)}
          </span>
        ))}
      </p>
    </div>
  );
}

interface HalfProps {
  label: string;
  shift: Shift | undefined;
  onAdd: () => void;
  onChange: (shift: Shift | undefined) => void;
}

function Half({ label, shift, onAdd, onChange }: HalfProps) {
  const id = useId();
  return (
    <fieldset className={shift ? "compartment filled" : "compartment"}>
      <legend>{label}</legend>
      {shift ? (
        <>
          <div className="pair">
            <TimeSelect
              label="Début"
              value={shift.start}
              onChange={(start) => onChange({ ...shift, start })}
            />
            <TimeSelect
              label="Fin"
              value={shift.end}
              onChange={(end) => onChange({ ...shift, end })}
            />
          </div>
          <button type="button" className="quiet small" onClick={() => onChange(undefined)}>
            <Icon name="close" size={16} />
            Retirer
          </button>
        </>
      ) : (
        <>
          <p id={id} className="hint">
            Ne travaille pas
          </p>
          <button type="button" aria-describedby={id} onClick={onAdd}>
            <Icon name="plus" size={18} />
            Ajouter une vacation
          </button>
        </>
      )}
    </fieldset>
  );
}

interface TimeProps {
  label: string;
  value: string;
  onChange: (time: string) => void;
}

function TimeSelect({ label, value, onChange }: TimeProps) {
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {TIMES.map((time) => (
          <option key={time} value={time}>
            {formatTime(time)}
          </option>
        ))}
      </select>
    </label>
  );
}

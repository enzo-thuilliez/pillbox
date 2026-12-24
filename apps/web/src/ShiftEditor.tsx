import { type Day, dayShiftsSchema, type Employee, type Shift, type Week } from "@pillbox/schema";
import { useState } from "react";
import { FormDialog } from "./FormDialog";
import { DAY_LABELS } from "./labels";
import { formatTime } from "./shifts";

/** Every half-hour from 7:00 to 21:00: wider than opening hours, for staff with fixed hours. */
const TIMES = Array.from({ length: 29 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 ? "30" : "00"}`;
});

const DEFAULTS: [Shift, Shift] = [
  { start: "08:30", end: "12:30" },
  { start: "14:00", end: "18:00" },
];

interface Props {
  employee: Employee;
  day: Day;
  week: Week;
  shifts: Shift[];
  onSave: (shifts: Shift[]) => Promise<void>;
  onClose: () => void;
}

export function ShiftEditor({ employee, day, week, shifts, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(shifts);

  const change = (index: number, part: Partial<Shift>) =>
    setDraft(draft.map((shift, i) => (i === index ? { ...shift, ...part } : shift)));

  async function submit() {
    if (!dayShiftsSchema.safeParse(draft).success) {
      return "Chaque vacation doit finir après son début, et une pause doit séparer la première de la seconde.";
    }
    await onSave(draft);
  }

  return (
    <FormDialog
      title={`${employee.name}, ${DAY_LABELS[day].toLowerCase()} (semaine ${week})`}
      onSubmit={submit}
      onClose={onClose}
    >
      {draft.length === 0 && <p>Repos</p>}
      {draft.map((shift, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: shifts have no identity but their position
        <fieldset key={index}>
          <legend>Vacation {index + 1}</legend>
          <TimeSelect
            label="Début"
            value={shift.start}
            onChange={(start) => change(index, { start })}
          />
          <TimeSelect label="Fin" value={shift.end} onChange={(end) => change(index, { end })} />
          <button
            type="button"
            className="remove"
            onClick={() => setDraft(draft.filter((_, i) => i !== index))}
          >
            Retirer
          </button>
        </fieldset>
      ))}
      {draft.length < 2 && (
        <button
          type="button"
          onClick={() => setDraft([...draft, draft.length === 0 ? DEFAULTS[0] : DEFAULTS[1]])}
        >
          Ajouter une vacation
        </button>
      )}
    </FormDialog>
  );
}

function TimeSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
}) {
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

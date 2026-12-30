import {
  type AbsenceInput,
  absenceInputSchema,
  absenceTypeSchema,
  type Employee,
} from "@pillbox/schema";
import { type ChangeEvent, useState } from "react";
import { FormDialog } from "./FormDialog";
import { ABSENCE_LABELS } from "./labels";
import { OPEN_TIMES, TimeField } from "./TimeField";
import { Choice } from "./ui/Choice";
import { Icon } from "./ui/Icon";

interface Props {
  employees: Employee[];
  /** Suggested first day. */
  date: string;
  onSave: (absence: AbsenceInput) => Promise<void>;
  onClose: () => void;
}

export function AbsenceForm({ employees, date, onSave, onClose }: Props) {
  const [partial, setPartial] = useState(false);

  async function submit(fields: FormData) {
    const absence = absenceInputSchema.safeParse({
      // A few hours away: the first day is the last one too.
      end_date: fields.get("start_date"),
      ...Object.fromEntries(fields),
    });
    if (!absence.success) {
      return partial
        ? "L'heure de fin doit être après l'heure de début."
        : "Le dernier jour doit être le même que le premier, ou après.";
    }
    await onSave(absence.data);
  }

  /** The last day follows the first one, so that a later start is not an error to correct. */
  function follow({ target }: ChangeEvent<HTMLInputElement>) {
    const last = target.form?.elements.namedItem("end_date");
    if (last instanceof HTMLInputElement && last.value < target.value) last.value = target.value;
  }

  return (
    <FormDialog
      title="Ajouter une absence"
      icon={<Icon name="away" />}
      detail="Le planning de la semaine tiendra compte de cette absence."
      onSubmit={submit}
      onClose={onClose}
    >
      <label className="field">
        Qui ?
        <select name="employee_id" required>
          {employees.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <Choice
        legend="Motif"
        name="type"
        options={absenceTypeSchema.options.map((type) => ({
          value: type,
          label: ABSENCE_LABELS[type],
        }))}
        defaultValue={absenceTypeSchema.options[0]}
      />
      <label className="toggle">
        <input
          type="checkbox"
          checked={partial}
          onChange={(change) => setPartial(change.target.checked)}
        />
        Quelques heures seulement
      </label>
      <div className="pair dates">
        <label className="field">
          {partial ? "Jour" : "Premier jour"}
          <input type="date" name="start_date" defaultValue={date} onChange={follow} required />
        </label>
        {!partial && (
          <label className="field">
            Dernier jour (inclus)
            <input type="date" name="end_date" defaultValue={date} required />
          </label>
        )}
      </div>
      {partial && (
        <div className="pair">
          <TimeField name="start_time" label="De" times={OPEN_TIMES.slice(0, -1)} time="14:00" />
          <TimeField name="end_time" label="À" times={OPEN_TIMES.slice(1)} time="16:00" />
        </div>
      )}
    </FormDialog>
  );
}

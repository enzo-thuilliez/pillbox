import {
  type AbsenceInput,
  absenceInputSchema,
  absenceTypeSchema,
  type Employee,
} from "@pillbox/schema";
import { FormDialog } from "./FormDialog";
import { ABSENCE_LABELS } from "./labels";

interface Props {
  employees: Employee[];
  /** Suggested first day. */
  date: string;
  onSave: (absence: AbsenceInput) => Promise<void>;
  onClose: () => void;
}

export function AbsenceForm({ employees, date, onSave, onClose }: Props) {
  async function submit(fields: FormData) {
    const absence = absenceInputSchema.safeParse(Object.fromEntries(fields));
    if (!absence.success) return "Le dernier jour doit être le même que le premier, ou après.";
    await onSave(absence.data);
  }

  return (
    <FormDialog title="Ajouter une absence" onSubmit={submit} onClose={onClose}>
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
      <label className="field">
        Motif
        <select name="type">
          {absenceTypeSchema.options.map((type) => (
            <option key={type} value={type}>
              {ABSENCE_LABELS[type]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Premier jour
        <input type="date" name="start_date" defaultValue={date} required />
      </label>
      <label className="field">
        Dernier jour (inclus)
        <input type="date" name="end_date" defaultValue={date} required />
      </label>
    </FormDialog>
  );
}

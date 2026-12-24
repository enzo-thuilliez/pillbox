import {
  type AbsenceInput,
  absenceInputSchema,
  absenceTypeSchema,
  type Employee,
} from "@pillbox/schema";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ABSENCE_LABELS } from "./labels";

interface Props {
  employees: Employee[];
  /** Suggested first day. */
  date: string;
  onSave: (absence: AbsenceInput) => Promise<void>;
  onClose: () => void;
}

export function AbsenceForm({ employees, date, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => dialog.current?.showModal(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const absence = absenceInputSchema.safeParse(fields);
    if (!absence.success) {
      setError("Le dernier jour doit être le même que le premier, ou après.");
      return;
    }
    setSaving(true);
    try {
      await onSave(absence.data);
    } catch {
      setError("L'enregistrement a échoué. Réessayez.");
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="absence-title">
      <form onSubmit={submit} className="stacked">
        <h2 id="absence-title">Ajouter une absence</h2>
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
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="primary" disabled={saving}>
            Enregistrer
          </button>
        </div>
      </form>
    </dialog>
  );
}

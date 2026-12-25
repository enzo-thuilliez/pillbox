import { type Day, daySchema } from "@pillbox/schema";
import { addDays, formatShortDate } from "./dates";
import { FormDialog } from "./FormDialog";

interface Props {
  monday: string;
  closedDays: Day[];
  onSave: (day: Day) => Promise<void>;
  onClose: () => void;
}

export function ClosureForm({ monday, closedDays, onSave, onClose }: Props) {
  async function submit(fields: FormData) {
    await onSave(daySchema.parse(fields.get("day")));
    return undefined;
  }
  return (
    <FormDialog title="Fermer un jour" onSubmit={submit} onClose={onClose}>
      <label className="field">
        Jour
        <select name="day">
          {daySchema.options.map(
            (day, index) =>
              !closedDays.includes(day) && (
                <option key={day} value={day}>
                  {formatShortDate(addDays(monday, index))}
                </option>
              ),
          )}
        </select>
      </label>
      <p>Personne ne travaillera ce jour-là. Les heures prévues sont retirées de la semaine.</p>
    </FormDialog>
  );
}

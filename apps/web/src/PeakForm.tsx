import { CLOSING, OPENING, type PeakInput, peakInputSchema } from "@pillbox/schema";
import { FormDialog } from "./FormDialog";
import { formatTime, TIMES } from "./shifts";

interface Props {
  /** Suggested day. */
  date: string;
  onSave: (peak: PeakInput) => Promise<void>;
  onClose: () => void;
}

const OPEN_TIMES = TIMES.filter((time) => time >= OPENING && time <= CLOSING);

export function PeakForm({ date, onSave, onClose }: Props) {
  async function submit(fields: FormData) {
    const peak = peakInputSchema.safeParse({
      ...Object.fromEntries(fields),
      staff: Number(fields.get("staff")),
    });
    if (!peak.success) {
      return peak.error.issues.some(({ path }) => path[0] === "date")
        ? "La pharmacie est fermée le dimanche."
        : "Le renfort doit finir après son début, pendant les heures d'ouverture (9h à 18h le samedi).";
    }
    await onSave(peak.data);
  }

  return (
    <FormDialog title="Ajouter un renfort" onSubmit={submit} onClose={onClose}>
      <label className="field">
        Jour
        <input type="date" name="date" defaultValue={date} required />
      </label>
      <div className="row">
        <TimeField name="start" label="De" times={OPEN_TIMES.slice(0, -1)} time="16:00" />
        <TimeField name="end" label="À" times={OPEN_TIMES.slice(1)} time="19:00" />
      </div>
      <label className="field">
        Personnes présentes en même temps
        <input type="number" name="staff" defaultValue={4} min={1} max={20} required />
      </label>
    </FormDialog>
  );
}

interface TimeProps {
  name: string;
  label: string;
  times: string[];
  time: string;
}

function TimeField({ name, label, times, time }: TimeProps) {
  return (
    <label className="field">
      {label}
      <select name={name} defaultValue={time}>
        {times.map((option) => (
          <option key={option} value={option}>
            {formatTime(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

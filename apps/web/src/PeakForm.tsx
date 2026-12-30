import { type PeakInput, peakInputSchema } from "@pillbox/schema";
import { FormDialog } from "./FormDialog";
import { OPEN_TIMES, TimeField } from "./TimeField";
import { Icon } from "./ui/Icon";
import { Stepper } from "./ui/Stepper";

interface Props {
  /** Suggested day. */
  date: string;
  onSave: (peak: PeakInput) => Promise<void>;
  onClose: () => void;
}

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
    <FormDialog
      title="Ajouter un renfort"
      icon={<Icon name="peak" />}
      detail="Pour un moment chargé : combien de personnes faut-il en même temps ?"
      onSubmit={submit}
      onClose={onClose}
    >
      <label className="field">
        Jour
        <input type="date" name="date" defaultValue={date} required />
      </label>
      <div className="pair">
        <TimeField name="start" label="De" times={OPEN_TIMES.slice(0, -1)} time="16:00" />
        <TimeField name="end" label="À" times={OPEN_TIMES.slice(1)} time="19:00" />
      </div>
      <Stepper
        label="Personnes présentes en même temps"
        name="staff"
        defaultValue={4}
        min={1}
        max={20}
      />
    </FormDialog>
  );
}

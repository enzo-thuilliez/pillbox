import { type Day, daySchema } from "@pillbox/schema";
import { addDays, formatShortDate } from "./dates";
import { FormDialog } from "./FormDialog";
import { Choice } from "./ui/Choice";
import { Icon } from "./ui/Icon";

interface Props {
  monday: string;
  closedDays: Day[];
  onSave: (day: Day) => Promise<void>;
  onClose: () => void;
}

export function ClosureForm({ monday, closedDays, onSave, onClose }: Props) {
  async function submit(fields: FormData) {
    const day = daySchema.safeParse(fields.get("day"));
    if (!day.success) return "Tous les jours de cette semaine sont déjà fermés.";
    await onSave(day.data);
  }
  return (
    <FormDialog
      title="Fermer un jour"
      icon={<Icon name="closed" />}
      detail="Personne ne travaillera ce jour-là."
      onSubmit={submit}
      onClose={onClose}
    >
      <Choice
        legend="Jour"
        name="day"
        className="by-three"
        hint="Les heures prévues ce jour-là sont retirées de la semaine. Vous pourrez rouvrir le jour."
        options={daySchema.options.map((day, index) => ({
          value: day,
          label: formatShortDate(addDays(monday, index)),
          disabled: closedDays.includes(day),
        }))}
        defaultValue={daySchema.options.find((day) => !closedDays.includes(day))}
      />
    </FormDialog>
  );
}

import { type Employee, type SwapInput, swapInputSchema } from "@pillbox/schema";
import { addDays } from "./dates";
import { FormDialog } from "./FormDialog";

interface Props {
  employees: Employee[];
  /** Suggested first day. */
  date: string;
  onSave: (swap: SwapInput) => Promise<void>;
  onClose: () => void;
}

const PROBLEMS: Record<string, string> = {
  "a swap needs two different employees": "Choisissez deux personnes différentes.",
  "a swap needs two different days": "Choisissez deux jours différents.",
};

export function SwapForm({ employees, date, onSave, onClose }: Props) {
  async function submit(fields: FormData) {
    const swap = swapInputSchema.safeParse(Object.fromEntries(fields));
    if (!swap.success) {
      const [issue] = swap.error.issues;
      return PROBLEMS[issue?.message ?? ""] ?? "La pharmacie est fermée le dimanche.";
    }
    await onSave(swap.data);
  }

  const person = (name: string, label: string, chosen?: string) => (
    <label className="field">
      {label}
      <select name={name} defaultValue={chosen}>
        {employees.map((employee) => (
          <option key={employee.id} value={employee.id}>
            {employee.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <FormDialog title="Ajouter un échange" onSubmit={submit} onClose={onClose}>
      {person("employee_id", "Qui demande l'échange ?")}
      <label className="field">
        Jour cédé
        <input type="date" name="date" defaultValue={date} required />
      </label>
      {person("other_employee_id", "Avec qui ?", employees[1]?.id)}
      <label className="field">
        Jour cédé en retour
        <input type="date" name="other_date" defaultValue={addDays(date, 1)} required />
      </label>
    </FormDialog>
  );
}

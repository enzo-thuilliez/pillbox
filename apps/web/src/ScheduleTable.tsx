import { type Day, daySchema, type Employee, type Schedule, type Week } from "@pillbox/schema";
import { DAY_LABELS, ROLE_LABELS } from "./labels";
import { contractHours, formatHours, formatTime, splitDay, weekHours } from "./shifts";

interface Props {
  employees: Employee[];
  schedule: Schedule;
  week: Week;
  onEdit: (employee: Employee, day: Day) => void;
}

export function ScheduleTable({ employees, schedule, week, onEdit }: Props) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Employé</th>
            {daySchema.options.map((day) => (
              <th key={day} scope="col">
                {DAY_LABELS[day]}
                <span className="halves" aria-hidden="true">
                  <span>Matin</span>
                  <span>Après-midi</span>
                </span>
              </th>
            ))}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((employee) => (
            <tr key={employee.id}>
              <th scope="row">
                {employee.name}
                <span className={`role ${employee.role}`}>{ROLE_LABELS[employee.role]}</span>
              </th>
              {daySchema.options.map((day) => (
                <td key={day}>
                  <DayCell
                    label={`Modifier ${employee.name}, ${DAY_LABELS[day].toLowerCase()}`}
                    shifts={schedule[week][employee.id]?.[day]}
                    onClick={() => onEdit(employee, day)}
                  />
                </td>
              ))}
              <Total
                worked={weekHours(schedule, week, employee.id)}
                contract={contractHours(employee, week)}
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DayCell({
  label,
  shifts,
  onClick,
}: {
  label: string;
  shifts: Parameters<typeof splitDay>[0];
  onClick: () => void;
}) {
  const [morning, afternoon] = splitDay(shifts).map(
    (shift) => shift && `${formatTime(shift.start)} – ${formatTime(shift.end)}`,
  );
  const content = [morning, afternoon].filter(Boolean).join(", ") || "repos";
  return (
    <button type="button" className="day" aria-label={`${label} : ${content}`} onClick={onClick}>
      <span className={morning && "shift"}>{morning}</span>
      <span className={afternoon && "shift"}>{afternoon}</span>
    </button>
  );
}

function Total({ worked, contract }: { worked: number; contract: number }) {
  return (
    <td className={worked === contract ? "total" : "total off-contract"}>
      {formatHours(worked)}
      {worked !== contract && <small>contrat : {formatHours(contract)}</small>}
    </td>
  );
}

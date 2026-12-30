import {
  type AbsentHours,
  type Day,
  daySchema,
  type Employee,
  type Shift,
  type Week,
  type WeekSchedule,
} from "@pillbox/schema";
import { addDays } from "./dates";
import { DAY_LABELS, ROLE_LABELS } from "./labels";
import {
  contractHours,
  formatHours,
  formatShift,
  formatShifts,
  sameShifts,
  splitDay,
  weekHours,
} from "./shifts";

interface Props {
  employees: Employee[];
  schedule: WeekSchedule;
  week: Week;
  /** The Monday of a dated week, to show the dates. */
  monday?: string;
  closedDays?: Day[];
  absentDays?: Record<string, Day[]>;
  absentHours?: Record<string, AbsentHours[]>;
  /** Hours accepted for this week, on top of the contract. */
  extraHours?: Record<string, number>;
  /** The schedule to compare with: the days that differ stand out. */
  before?: WeekSchedule | undefined;
  onEdit?: (employee: Employee, day: Day) => void;
}

export function ScheduleTable(props: Props) {
  const { employees, schedule, week, monday, before, onEdit } = props;
  const { closedDays = [], absentDays = {}, absentHours = {}, extraHours = {} } = props;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Employé</th>
            {daySchema.options.map((day, index) => (
              <th key={day} scope="col">
                {DAY_LABELS[day]}
                {monday && ` ${Number(addDays(monday, index).slice(8))}`}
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
            <tr key={employee.id} className={employee.role}>
              <th scope="row">
                {employee.name}
                <span className={`role ${employee.role}`}>{ROLE_LABELS[employee.role]}</span>
              </th>
              {daySchema.options.map((day) => {
                const shifts = schedule[employee.id]?.[day] ?? [];
                if (closedDays.includes(day)) {
                  return (
                    <td key={day} className="absent">
                      Fermé
                    </td>
                  );
                }
                if (absentDays[employee.id]?.includes(day)) {
                  return (
                    <td key={day} className="absent">
                      Absent·e
                    </td>
                  );
                }
                if (onEdit) {
                  const label = `Modifier ${employee.name}, ${DAY_LABELS[day].toLowerCase()}`;
                  return (
                    <td key={day}>
                      <button
                        type="button"
                        className="day"
                        aria-label={`${label} : ${formatShifts(shifts)}`}
                        onClick={() => onEdit(employee, day)}
                      >
                        <Halves shifts={shifts} />
                      </button>
                    </td>
                  );
                }
                const previous = before?.[employee.id]?.[day] ?? [];
                const away = absentHours[employee.id]?.filter((hours) => hours.day === day) ?? [];
                const changed = before !== undefined && !sameShifts(previous, shifts);
                return (
                  <td key={day} className={changed ? "changed" : undefined}>
                    <div className="day">
                      <Halves shifts={shifts} />
                    </div>
                    {away.length > 0 && <small>absent·e : {formatShifts(away)}</small>}
                    {changed && <small>avant : {formatShifts(previous)}</small>}
                  </td>
                );
              })}
              <Total
                worked={weekHours(schedule, employee.id, absentDays[employee.id])}
                // Closed days, absences and accepted hours change what is due this week: there is nothing to compare with.
                contract={
                  closedDays.length > 0 ||
                  absentDays[employee.id] ||
                  absentHours[employee.id] ||
                  extraHours[employee.id]
                    ? undefined
                    : contractHours(employee, week)
                }
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Halves({ shifts }: { shifts: Shift[] }) {
  const [morning, afternoon] = splitDay(shifts);
  // A few hours away can cut a day into three.
  const rest = shifts.slice(2);
  return (
    <>
      <span className={morning && "shift"}>{morning && formatShift(morning)}</span>
      <span className={afternoon && "shift"}>
        {afternoon && [afternoon, ...rest].map(formatShift).join(", ")}
      </span>
    </>
  );
}

function Total({ worked, contract }: { worked: number; contract: number | undefined }) {
  const differs = contract !== undefined && worked !== contract;
  return (
    <td className={differs ? "total off-contract" : "total"}>
      {formatHours(worked)}
      {differs && <small>contrat : {formatHours(contract)}</small>}
    </td>
  );
}

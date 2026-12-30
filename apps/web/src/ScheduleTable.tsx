import {
  type AbsentHours,
  type Day,
  daySchema,
  type Employee,
  type Shift,
  type Week,
  type WeekSchedule,
} from "@pillbox/schema";
import { DayView } from "./DayView";
import { addDays, today } from "./dates";
import { DAY_LABELS, ROLE_LABELS } from "./labels";
import { contractHours, formatHours, formatShifts, sameShifts, weekHours } from "./shifts";
import { Halves } from "./ui/Shift";
import { useNarrow } from "./ui/useNarrow";

export interface ScheduleProps {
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

/** The whole week side by side, or one day at a time on a phone. */
export function ScheduleTable(props: ScheduleProps) {
  if (!useNarrow()) return <WeekTable {...props} />;
  return (
    <>
      <DayView {...props} />
      {/* Paper always gets the whole week. */}
      <div className="print-only">
        <WeekTable {...props} />
      </div>
    </>
  );
}

/** What one person does on one day. */
export function dayOf(props: ScheduleProps, id: string, day: Day) {
  const shifts = props.schedule[id]?.[day] ?? [];
  const previous = props.before?.[id]?.[day] ?? [];
  const closed = props.closedDays?.includes(day) ?? false;
  const absent = props.absentDays?.[id]?.includes(day) ?? false;
  return {
    shifts,
    previous,
    closed,
    absent,
    away: props.absentHours?.[id]?.filter((hours) => hours.day === day) ?? [],
    changed: props.before !== undefined && !closed && !absent && !sameShifts(previous, shifts),
  };
}

/**
 * The contract to compare with. None when closed days, absences or accepted hours change what is
 * due this week.
 */
export function contractOf(props: ScheduleProps, employee: Employee): number | undefined {
  const { closedDays = [], absentDays, absentHours, extraHours, week } = props;
  const { id } = employee;
  return closedDays.length > 0 || absentDays?.[id] || absentHours?.[id] || extraHours?.[id]
    ? undefined
    : contractHours(employee, week);
}

function WeekTable(props: ScheduleProps) {
  const { employees, schedule, monday, onEdit } = props;
  const now = today();
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Employé</th>
            {daySchema.options.map((day, index) => (
              <th
                key={day}
                scope="col"
                className={monday && addDays(monday, index) === now ? "today" : undefined}
              >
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
          {employees.map((employee, row) => (
            <tr
              key={employee.id}
              className={employee.role}
              style={{ "--row": row } as React.CSSProperties}
            >
              <th scope="row">
                {employee.name}
                <span className={`role ${employee.role}`}>{ROLE_LABELS[employee.role]}</span>
              </th>
              {daySchema.options.map((day) => {
                const { shifts, previous, closed, absent, away, changed } = dayOf(
                  props,
                  employee.id,
                  day,
                );
                if (closed || absent) {
                  return (
                    <td key={day} className="absent">
                      {closed ? "Fermé" : "Absent·e"}
                    </td>
                  );
                }
                if (onEdit) {
                  return (
                    <td key={day}>
                      <EditDay employee={employee} day={day} shifts={shifts} onEdit={onEdit} />
                    </td>
                  );
                }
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
                worked={weekHours(schedule, employee.id, props.absentDays?.[employee.id])}
                contract={contractOf(props, employee)}
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface EditDayProps {
  employee: Employee;
  day: Day;
  shifts: Shift[];
  onEdit: (employee: Employee, day: Day) => void;
}

export function EditDay({ employee, day, shifts, onEdit }: EditDayProps) {
  const label = `Modifier ${employee.name}, ${DAY_LABELS[day].toLowerCase()}`;
  return (
    <button
      type="button"
      className="day"
      aria-label={`${label} : ${formatShifts(shifts)}`}
      onClick={() => onEdit(employee, day)}
    >
      <Halves shifts={shifts} />
    </button>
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

import { type Day, daySchema } from "@pillbox/schema";
import { useState } from "react";
import { addDays, today } from "./dates";
import { DAY_LABELS, ROLE_LABELS } from "./labels";
import { contractOf, dayOf, EditDay, type ScheduleProps } from "./ScheduleTable";
import { formatHours, formatShifts, weekHours } from "./shifts";
import { trayOf } from "./trays";
import { Avatar, Tray } from "./ui/Capsule";
import { Halves } from "./ui/Shift";

/** One day at a time: the whole team fits on a phone. */
export function DayView(props: ScheduleProps) {
  const { employees, schedule, monday, onEdit } = props;
  const [day, setDay] = useState<Day>(
    () =>
      daySchema.options.find((_, index) => monday && addDays(monday, index) === today()) ??
      "monday",
  );
  const people = employees.map((employee) => ({ employee, ...dayOf(props, employee.id, day) }));
  const working = people.filter(({ shifts, closed, absent }) => shifts[0] && !closed && !absent);
  const closed = props.closedDays?.includes(day);

  return (
    <section className="day-view" aria-label="Planning jour par jour">
      <fieldset className="day-picker">
        <legend className="visually-hidden">Jour affiché</legend>
        {daySchema.options.map((option, index) => {
          const changed = employees.some(({ id }) => dayOf(props, id, option).changed);
          return (
            <label key={option} className={changed ? "has-changes" : undefined}>
              <input
                type="radio"
                name="day"
                checked={day === option}
                onChange={() => setDay(option)}
              />
              <span aria-hidden="true">{DAY_LABELS[option].slice(0, 3)}</span>
              {monday && <b aria-hidden="true">{Number(addDays(monday, index).slice(8))}</b>}
              <span className="visually-hidden">
                {DAY_LABELS[option]}
                {changed && ", avec des changements"}
              </span>
            </label>
          );
        })}
      </fieldset>
      <p className="day-summary" role="status">
        <strong>{DAY_LABELS[day]}</strong> :{" "}
        {closed
          ? "pharmacie fermée"
          : `${working.length} personne${working.length > 1 ? "s" : ""} sur ${employees.length}`}
      </p>
      <ul key={day}>
        {people.map(({ employee, shifts, previous, absent, away, changed, closed }, row) => {
          const { id, name, role } = employee;
          const contract = contractOf(props, employee);
          const worked = weekHours(schedule, id, props.absentDays?.[id]);
          return (
            <li
              key={id}
              className={`${role}${changed ? " changed" : ""}`}
              style={{ "--row": row } as React.CSSProperties}
            >
              <Avatar name={name} role={role} />
              <div className="person">
                <strong>{name}</strong>
                <span className={`role ${role}`}>{ROLE_LABELS[role]}</span>
              </div>
              <div className="person-week">
                <Tray days={trayOf(props, id)} role={role} />
                <span
                  className={contract !== undefined && contract !== worked ? "off-contract" : ""}
                >
                  {formatHours(worked)}
                  <span className="visually-hidden"> dans la semaine</span>
                  {contract !== undefined && contract !== worked && ` / ${formatHours(contract)}`}
                </span>
              </div>
              {closed || absent ? (
                <p className="absent">{closed ? "Fermé" : "Absent·e"}</p>
              ) : onEdit ? (
                <EditDay employee={employee} day={day} shifts={shifts} onEdit={onEdit} />
              ) : shifts.length === 0 ? (
                <p className="rest">Repos</p>
              ) : (
                <div className="day">
                  <Halves shifts={shifts} />
                </div>
              )}
              {away.length > 0 && <small>absent·e : {formatShifts(away)}</small>}
              {changed && <small>avant : {formatShifts(previous)}</small>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import type { Employee, Event } from "@pillbox/schema";
import type { Ref } from "react";
import { changedWeeks, summarize } from "./events";
import { Avatar, Tray } from "./ui/Capsule";
import { Icon } from "./ui/Icon";

const CONFIRM = {
  absence: "Confirmer l'absence",
  peak: "Confirmer le renfort",
  swap: "Confirmer l'échange",
};

interface Props {
  event: Event;
  employees: Employee[];
  busy: boolean;
  onConfirm: () => void;
  onCorrect: () => void;
  onDrop: () => void;
  ref: Ref<HTMLElement>;
}

function peopleOf(event: Event): string[] {
  switch (event.type) {
    case "absence":
      return [event.data.employee_id];
    case "peak":
      return [];
    case "swap":
      return [event.data.employee_id, event.data.other_employee_id];
  }
}

/** What the copilot understood, as the label a pharmacy sticks on a box. */
export function RequestCard({ event, employees, busy, onConfirm, onCorrect, onDrop, ref }: Props) {
  const find = (id: string) => employees.find((employee) => employee.id === id);
  const { who, what, when } = summarize(event, (id) => find(id)?.name);
  const weeks = changedWeeks(event);
  return (
    <section ref={ref} className="label" aria-label="Demande à confirmer">
      <div className="label-stub" aria-hidden="true">
        {event.type === "peak" && <Icon name="peak" size={30} />}
        {peopleOf(event).map((id) => {
          const person = find(id);
          return person && <Avatar key={id} name={person.name} role={person.role} />;
        })}
      </div>
      <div className="label-body">
        <dl>
          <div>
            <dt>Qui</dt>
            <dd>{who}</dd>
          </div>
          <div>
            <dt>Quoi</dt>
            <dd>{what}</dd>
          </div>
          <div>
            <dt>Quand</dt>
            <dd>
              {when.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </dd>
          </div>
        </dl>
        {/* Beyond two weeks, the dates say it better. */}
        {weeks.length < 3 && (
          <div className="label-weeks">
            {weeks.map(({ monday, days }) => (
              <Tray key={monday} days={days} />
            ))}
          </div>
        )}
        <p className="label-notice">
          <Icon name="info" size={18} />
          Rien n'est enregistré tant que vous n'avez pas confirmé.
        </p>
        <div className="label-actions">
          {/* Not `disabled` while saving: the button would lose the focus. */}
          <button type="button" className="primary" aria-disabled={busy} onClick={onConfirm}>
            <Icon name="check" />
            {CONFIRM[event.type]}
          </button>
          <button type="button" aria-disabled={busy} onClick={onCorrect}>
            <Icon name="edit" size={18} />
            Corriger
          </button>
          <button
            type="button"
            className="quiet"
            aria-label="Abandonner cette demande"
            aria-disabled={busy}
            onClick={onDrop}
          >
            Abandonner
          </button>
        </div>
      </div>
    </section>
  );
}

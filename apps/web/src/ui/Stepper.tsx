import { useId, useRef } from "react";
import { Icon } from "./Icon";

interface Props {
  label: string;
  name: string;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
}

/** A number with a button on each side. The arrow keys do the same, so the buttons are for touch. */
export function Stepper({ label, step = 1, ...field }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const move = (direction: "stepUp" | "stepDown") => {
    input.current?.[direction]();
    // The form does not hear about a value set by code.
    input.current?.dispatchEvent(new Event("input", { bubbles: true }));
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => move("stepDown")}>
          <Icon name="minus" size={18} />
        </button>
        <input id={id} ref={input} type="number" step={step} required {...field} />
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => move("stepUp")}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    </div>
  );
}

import { type ReactNode, useId } from "react";

interface Option<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  /** Extra class, such as a role that colours the option. */
  className?: string;
}

interface Props<T extends string> {
  legend: string;
  /** Keeps the legend for screen readers only, when the options speak for themselves. */
  hideLegend?: boolean;
  hint?: string;
  /** Name of the form field. */
  name: string;
  options: Option<T>[];
  /** `switch`: one capsule with a thumb that slides. `chips`: separate capsules that wrap. */
  look?: "switch" | "chips";
  className?: string;
  value?: T;
  defaultValue?: T | undefined;
  onChange?: (value: T) => void;
}

/** A short list shown whole: radio buttons that look like capsules. */
export function Choice<T extends string>({
  legend,
  hideLegend,
  hint,
  name,
  options,
  look = "chips",
  className = "",
  value,
  defaultValue,
  onChange,
}: Props<T>) {
  const hintId = useId();
  return (
    <fieldset className={`choice ${look} ${className}`} aria-describedby={hint && hintId}>
      <legend className={hideLegend ? "visually-hidden" : undefined}>{legend}</legend>
      <div className="choice-options" style={{ "--count": options.length } as React.CSSProperties}>
        {options.map((option) => (
          <label key={option.value} className={option.className}>
            <input
              type="radio"
              name={name}
              value={option.value}
              disabled={option.disabled}
              {...(value === undefined
                ? { defaultChecked: option.value === defaultValue }
                : { checked: option.value === value })}
              onChange={() => onChange?.(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="hint">
          {hint}
        </p>
      )}
    </fieldset>
  );
}

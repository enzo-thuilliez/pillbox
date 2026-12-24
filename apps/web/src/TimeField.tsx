import { CLOSING, OPENING } from "@pillbox/schema";
import { formatTime, TIMES } from "./shifts";

export const OPEN_TIMES = TIMES.filter((time) => time >= OPENING && time <= CLOSING);

interface TimeProps {
  name: string;
  label: string;
  times: string[];
  time: string;
}

export function TimeField({ name, label, times, time }: TimeProps) {
  return (
    <label className="field">
      {label}
      <select name={name} defaultValue={time}>
        {times.map((option) => (
          <option key={option} value={option}>
            {formatTime(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

import type { Shift as Hours } from "@pillbox/schema";
import { formatShift, formatTime, splitDay } from "../shifts";

/** A shift as a capsule: it starts on the coloured half and ends on the light one. */
export function Shift({ hours }: { hours: Hours }) {
  return (
    <span className="shift">
      <b>{formatTime(hours.start)}</b>
      <span className="dash"> – </span>
      <b>{formatTime(hours.end)}</b>
    </span>
  );
}

/** The two compartments of a day. */
export function Halves({ shifts }: { shifts: Hours[] }) {
  const [morning, afternoon] = splitDay(shifts);
  // A few hours away can cut a day into three.
  const later = afternoon ? [afternoon, ...shifts.slice(2)] : [];
  return (
    <>
      <span className="slot">
        {morning && <Shift key={formatShift(morning)} hours={morning} />}
      </span>
      <span className="slot">
        {later.map((hours) => (
          // The key makes a capsule that changes drop into place again.
          <Shift key={formatShift(hours)} hours={hours} />
        ))}
      </span>
    </>
  );
}

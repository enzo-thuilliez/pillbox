import type { AbsenceInput, Event, PeakInput, SwapInput } from "@pillbox/schema";
import { addDays, formatShortDate, mondayOf } from "./dates";
import { ABSENCE_LABELS } from "./labels";
import { formatTime } from "./shifts";
import type { Slot } from "./ui/Capsule";

const UNKNOWN = "Personne inconnue";

/** "du lun. 4 janv. au jeu. 7 janv.", or "le mar. 5 janv., de 14h à 16h" */
function absenceDates({ start_date, end_date, start_time, end_time }: AbsenceInput): string {
  const dates =
    start_date === end_date
      ? `le ${formatShortDate(start_date)}`
      : `du ${formatShortDate(start_date)} au ${formatShortDate(end_date)}`;
  const times =
    start_time && end_time ? `, de ${formatTime(start_time)} à ${formatTime(end_time)}` : "";
  return `${dates}${times}`;
}

/** "Sam : maladie, du lun. 4 janv. au jeu. 7 janv.", or "le mar. 5 janv., de 14h à 16h" */
export const describeAbsence = (absence: AbsenceInput, name = UNKNOWN): string =>
  `${name} : ${ABSENCE_LABELS[absence.type].toLowerCase()}, ${absenceDates(absence)}`;

/** "le mar. 5 janv., de 14h à 18h, 4 personnes présentes" */
export const describePeak = (peak: PeakInput): string => `${peakDates(peak)}, ${peakStaff(peak)}`;

const peakDates = ({ date, start, end }: PeakInput) =>
  `le ${formatShortDate(date)}, de ${formatTime(start)} à ${formatTime(end)}`;
const peakStaff = ({ staff }: PeakInput) =>
  staff > 1 ? `${staff} personnes présentes` : "1 personne présente";

/** "Sam cède le lun. 4 janv., Lou cède le mar. 5 janv." */
export function describeSwap(swap: SwapInput, nameOf: (id: string) => string | undefined): string {
  const { employee_id, date, other_employee_id, other_date } = swap;
  return `${nameOf(employee_id)} cède le ${formatShortDate(date)}, ${nameOf(other_employee_id)} cède le ${formatShortDate(other_date)}`;
}

export function describeEvent(event: Event, nameOf: (id: string) => string | undefined): string {
  switch (event.type) {
    case "absence":
      return describeAbsence(event.data, nameOf(event.data.employee_id));
    case "peak":
      return `Renfort : ${describePeak(event.data)}`;
    case "swap":
      return `Échange : ${describeSwap(event.data, nameOf)}`;
  }
}

/** The same request, field by field. */
export interface Summary {
  who: string;
  what: string;
  /** One line per date to read. */
  when: string[];
}

export function summarize(event: Event, nameOf: (id: string) => string | undefined): Summary {
  switch (event.type) {
    case "absence":
      return {
        who: nameOf(event.data.employee_id) ?? UNKNOWN,
        what: ABSENCE_LABELS[event.data.type],
        when: [absenceDates(event.data)],
      };
    case "peak":
      return { who: peakStaff(event.data), what: "Renfort", when: [peakDates(event.data)] };
    case "swap": {
      const { employee_id, date, other_employee_id, other_date } = event.data;
      const name = nameOf(employee_id) ?? UNKNOWN;
      const other = nameOf(other_employee_id) ?? UNKNOWN;
      return {
        who: `${name} et ${other}`,
        what: "Échange de jours",
        when: [
          `${name} cède le ${formatShortDate(date)}`,
          `${other} cède le ${formatShortDate(other_date)}`,
        ],
      };
    }
  }
}

/** The first and last days a request changes. */
export function daysOf({ type, data }: Event): [first: string, last: string] {
  switch (type) {
    case "absence":
      return [data.start_date, data.end_date];
    case "peak":
      return [data.date, data.date];
    case "swap":
      return data.date < data.other_date
        ? [data.date, data.other_date]
        : [data.other_date, data.date];
  }
}

/** The hours a request is limited to, if any. */
function hoursOf(event: Event): [start?: string, end?: string] {
  if (event.type === "peak") return [event.data.start, event.data.end];
  const { start_time, end_time } = event.type === "absence" ? event.data : {};
  return start_time && end_time ? [start_time, end_time] : [];
}

/** What the request touches, drawn by `Tray`: one entry per week. */
export function changedWeeks(event: Event): { monday: string; days: [Slot, Slot][] }[] {
  const [first, last] = daysOf(event);
  const [start = "00:00", end = "24:00"] = hoursOf(event);
  const touched = (date: string) =>
    event.type === "swap" ? date === first || date === last : first <= date && date <= last;
  const weeks = [];
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 6 }, (_, day): [Slot, Slot] =>
      touched(addDays(monday, day))
        ? [start < "13:00" ? "changed" : "empty", end > "13:00" ? "changed" : "empty"]
        : ["empty", "empty"],
    );
    weeks.push({ monday, days });
  }
  return weeks;
}

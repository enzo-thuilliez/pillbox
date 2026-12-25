import type { AbsenceInput, Event, PeakInput, SwapInput } from "@pillbox/schema";
import { formatShortDate } from "./dates";
import { ABSENCE_LABELS } from "./labels";
import { formatTime } from "./shifts";

/** "Sam : maladie, du lun. 4 janv. au jeu. 7 janv.", or "le mar. 5 janv., de 14h à 16h" */
export function describeAbsence(absence: AbsenceInput, name = "Personne inconnue"): string {
  const { type, start_date, end_date, start_time, end_time } = absence;
  const dates =
    start_date === end_date
      ? `le ${formatShortDate(start_date)}`
      : `du ${formatShortDate(start_date)} au ${formatShortDate(end_date)}`;
  const times =
    start_time && end_time ? `, de ${formatTime(start_time)} à ${formatTime(end_time)}` : "";
  return `${name} : ${ABSENCE_LABELS[type].toLowerCase()}, ${dates}${times}`;
}

/** "le mar. 5 janv., de 14h à 18h, 4 personnes présentes" */
export function describePeak({ date, start, end, staff }: PeakInput): string {
  const people = staff > 1 ? `${staff} personnes présentes` : "1 personne présente";
  return `le ${formatShortDate(date)}, de ${formatTime(start)} à ${formatTime(end)}, ${people}`;
}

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

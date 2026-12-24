import type { AbsenceInput, Event } from "@pillbox/schema";
import { formatShortDate } from "./dates";
import { ABSENCE_LABELS } from "./labels";
import { formatTime } from "./shifts";

/** "Sam : maladie, du lun. 4 janv. au jeu. 7 janv." */
export function describeAbsence(absence: AbsenceInput, name = "Personne inconnue"): string {
  const { type, start_date, end_date } = absence;
  const dates =
    start_date === end_date
      ? `le ${formatShortDate(start_date)}`
      : `du ${formatShortDate(start_date)} au ${formatShortDate(end_date)}`;
  return `${name} : ${ABSENCE_LABELS[type].toLowerCase()}, ${dates}`;
}

export function describeEvent(event: Event, nameOf: (id: string) => string | undefined): string {
  switch (event.type) {
    case "absence":
      return describeAbsence(event.data, nameOf(event.data.employee_id));
    case "peak": {
      const { date, start, end, staff } = event.data;
      return `Renfort le ${formatShortDate(date)}, de ${formatTime(start)} à ${formatTime(end)} : ${staff} en même temps`;
    }
    case "swap": {
      const { employee_id, date, other_employee_id, other_date } = event.data;
      return `Échange : ${nameOf(employee_id)} cède le ${formatShortDate(date)}, ${nameOf(other_employee_id)} cède le ${formatShortDate(other_date)}`;
    }
  }
}

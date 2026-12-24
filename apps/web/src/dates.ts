/** Dates are "YYYY-MM-DD" strings, computed in UTC so that summer time never shifts a day. */

export const addDays = (date: string, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
};

/** The Monday of the week to plan: this week's, or the next one on a Sunday. */
export function currentMonday(now = new Date()): string {
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  return addDays(today.toISOString().slice(0, 10), 1 - today.getUTCDay());
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
  return (date: string) => formatter.format(new Date(date));
};

/** "4 janvier 2027" */
export const formatLongDate = format({ day: "numeric", month: "long", year: "numeric" });
/** "lun. 4 janv." */
export const formatShortDate = format({ weekday: "short", day: "numeric", month: "short" });

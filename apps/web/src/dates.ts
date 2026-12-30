/** Dates are "YYYY-MM-DD" strings, computed in UTC so that summer time never shifts a day. */

export const addDays = (date: string, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
};

/** The Monday of the week that plans this date: a Sunday, closed, leads to the next week. */
export const mondayOf = (date: string) => addDays(date, 1 - new Date(date).getUTCDay());

/** The date on the user's clock. */
export const today = (now = new Date()) =>
  new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);

export const currentMonday = (now = new Date()) => mondayOf(today(now));

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
  return (date: string) => formatter.format(new Date(date));
};

/** "4 janvier 2027" */
export const formatLongDate = format({ day: "numeric", month: "long", year: "numeric" });
/** "lun. 4 janv." */
export const formatShortDate = format({ weekday: "short", day: "numeric", month: "short" });

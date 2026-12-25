export type Holiday =
  | "new_year"
  | "easter_monday"
  | "labour_day"
  | "victory_day"
  | "ascension"
  | "whit_monday"
  | "bastille_day"
  | "assumption"
  | "all_saints"
  | "armistice"
  | "christmas";

const FIXED: Record<string, Holiday> = {
  "01-01": "new_year",
  "05-01": "labour_day",
  "05-08": "victory_day",
  "07-14": "bastille_day",
  "08-15": "assumption",
  "11-01": "all_saints",
  "11-11": "armistice",
  "12-25": "christmas",
};

/** Days after Easter Sunday. */
const MOVING: Record<number, Holiday> = { 1: "easter_monday", 39: "ascension", 50: "whit_monday" };

/** Easter Sunday as a UTC time (anonymous Gregorian algorithm). */
function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monthAndDay = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(monthAndDay / 31) - 1, (monthAndDay % 31) + 1);
}

/** The French public holiday on this date ("YYYY-MM-DD"), if any. Without those of Alsace-Moselle. */
export function holidayOn(date: string): Holiday | undefined {
  const sinceEaster = (Date.parse(date) - easter(Number(date.slice(0, 4)))) / (24 * 60 * 60 * 1000);
  return MOVING[sinceEaster] ?? FIXED[date.slice(5)];
}

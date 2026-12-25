import { expect, test } from "vitest";
import { holidayOn } from "./holiday";

test("knows the French public holidays, the moving ones included", () => {
  const dates = [
    ...["2026-04-06", "2026-05-14", "2026-05-25", "2026-12-25"],
    ...["2027-03-29", "2027-05-06", "2027-05-17", "2027-07-14"],
    // The earliest and the latest Easter around.
    ...["2008-03-24", "2038-04-26"],
  ];
  expect(dates.map(holidayOn)).toEqual([
    ...["easter_monday", "ascension", "whit_monday", "christmas"],
    ...["easter_monday", "ascension", "whit_monday", "bastille_day"],
    ...["easter_monday", "easter_monday"],
  ]);
  expect(["2026-12-24", "2026-04-05", "2027-05-07"].map(holidayOn)).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
});

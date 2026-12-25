-- Days that differ from the calendar: a public holiday opened, or any other day closed.
CREATE TABLE special_days (
  date TEXT PRIMARY KEY,
  closed INTEGER NOT NULL CHECK (closed IN (0, 1))
) WITHOUT ROWID;

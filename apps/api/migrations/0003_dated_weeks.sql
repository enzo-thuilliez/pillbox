-- The Monday of any week A: tells whether a date falls in week A or B.
CREATE TABLE cycle (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  week_a_monday TEXT NOT NULL
);

-- What the solver last proposed for a week, one row per objective, until one is applied.
CREATE TABLE week_options (
  monday TEXT NOT NULL,
  objective TEXT NOT NULL,
  schedule TEXT NOT NULL CHECK (json_valid(schedule)),
  PRIMARY KEY (monday, objective)
) WITHOUT ROWID;

-- Applied schedules. The latest one of a week is in force; undo deletes it.
CREATE TABLE week_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  monday TEXT NOT NULL,
  schedule TEXT NOT NULL CHECK (json_valid(schedule)),
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX week_versions_by_monday ON week_versions (monday, id);

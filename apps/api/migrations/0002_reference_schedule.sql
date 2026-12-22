-- The reference schedule: the one in force, for both weeks of the cycle.
CREATE TABLE shifts (
  employee_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  week TEXT NOT NULL CHECK (week IN ('A', 'B')),
  day TEXT NOT NULL CHECK (
    day IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday')
  ),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  PRIMARY KEY (employee_id, week, day, start_time),
  CHECK (start_time < end_time)
) WITHOUT ROWID;

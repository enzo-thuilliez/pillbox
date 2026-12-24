-- Two employees trade a day: each one works on the day the other gives away.
CREATE TABLE swaps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  other_employee_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  other_date TEXT NOT NULL,
  CHECK (employee_id <> other_employee_id AND date <> other_date)
);
CREATE INDEX swaps_employee ON swaps (employee_id);
CREATE INDEX swaps_other_employee ON swaps (other_employee_id);

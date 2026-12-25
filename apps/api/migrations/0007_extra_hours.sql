-- Hours the user accepted for one week, on top of the contract; negative for fewer.
CREATE TABLE extra_hours (
  monday TEXT NOT NULL,
  employee_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  hours REAL NOT NULL,
  PRIMARY KEY (monday, employee_id)
) WITHOUT ROWID;

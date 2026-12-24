-- IDs are never reused (AUTOINCREMENT), so a pseudonym such as E3 always means the same person.
CREATE TABLE employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('pharmacist', 'technician', 'student', 'packer')),
  hours_a REAL NOT NULL,
  hours_b REAL NOT NULL,
  active INTEGER NOT NULL CHECK (active IN (0, 1)),
  notes TEXT NOT NULL
);

-- `definition` holds the type-specific part as JSON, validated by packages/schema.
CREATE TABLE rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  active INTEGER NOT NULL CHECK (active IN (0, 1)),
  definition TEXT NOT NULL CHECK (json_valid(definition))
);
CREATE INDEX rules_employee ON rules (employee_id);

CREATE TABLE absences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('vacation', 'sick', 'parental', 'other')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  CHECK (start_date <= end_date)
);
CREATE INDEX absences_employee ON absences (employee_id);

-- One-off needs for more staff on a date.
CREATE TABLE peaks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  staff INTEGER NOT NULL,
  CHECK (start < end)
);
CREATE INDEX peaks_by_date ON peaks (date);

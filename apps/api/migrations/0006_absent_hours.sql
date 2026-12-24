-- An absence of a few hours, on a single day. Both are null for whole days.
ALTER TABLE absences ADD COLUMN start_time TEXT;
ALTER TABLE absences ADD COLUMN end_time TEXT;

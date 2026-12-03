-- The last day the register is filled in for each student. Attendance counts up to this day,
-- so a day the teacher hasn't marked yet (often today) isn't counted as "in class".
alter table acct_students add column if not exists marked_to date;

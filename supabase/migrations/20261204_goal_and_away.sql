-- A student's own goal ("My goal" in the app), and the "I'll be away" notes they send the teacher.
alter table acct_students add column if not exists goal jsonb;
create table if not exists acct_away (
  id bigserial primary key,
  username text not null,
  name text,
  day_from date not null,
  day_to date not null,
  reason text,
  created_at timestamptz not null default now()
);
alter table acct_away enable row level security;

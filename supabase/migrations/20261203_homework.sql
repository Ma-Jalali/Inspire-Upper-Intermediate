-- Homework done inside the app. One row per student per homework day: the questions they were
-- given (with the answer key, kept here on the server), when they opened it, what they answered,
-- and their first-try score. Only the account function (service role) reads or writes it.
create table if not exists acct_hw (
  id bigserial primary key,
  username text not null,
  day date not null,
  unit int,
  kind text not null,
  items jsonb not null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  answers jsonb,
  correct int,
  total int,
  seconds int,
  late boolean,
  unique (username, day)
);
create index if not exists acct_hw_day on acct_hw (day);
alter table acct_hw enable row level security;

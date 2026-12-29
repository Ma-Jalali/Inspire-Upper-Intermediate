-- Homework in three parts of about five minutes. One row per student, day and part: the questions they
-- were given (with the answer key, kept here on the server), what they answered and their first-try
-- score. Homework from before the change stays in acct_hw. Only the account function reads or writes it.
create table if not exists public.acct_hw_parts (
  id bigserial primary key,
  username text not null,
  day date not null,
  part smallint not null check (part between 1 and 3),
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
  unique (username, day, part)
);
create index if not exists acct_hw_parts_day on public.acct_hw_parts (day);
alter table public.acct_hw_parts enable row level security;
revoke all on public.acct_hw_parts from anon, authenticated;
revoke all on sequence public.acct_hw_parts_id_seq from anon, authenticated;
comment on table public.acct_hw_parts is 'Private: homework parts. No RLS policies on purpose: only the account edge function (service role) reads it.';

-- Reminders for signed-in students: which phone belongs to which student, and when to remind them.
-- (Phones that aren't signed in keep their reminder in app_storage, with no name.)
create table if not exists public.acct_push (
  device text primary key,
  username text not null references public.acct_students(username) on delete cascade on update cascade,
  sub jsonb not null,
  is_on boolean not null default true,
  at_time text not null default '12:30' check (at_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  sent_day date,
  updated_at timestamptz not null default now()
);
create index if not exists acct_push_user on public.acct_push (username);
alter table public.acct_push enable row level security;
revoke all on public.acct_push from anon, authenticated;
comment on table public.acct_push is 'Private: phone reminders for signed-in students. No RLS policies on purpose: only the edge functions (service role) read it.';

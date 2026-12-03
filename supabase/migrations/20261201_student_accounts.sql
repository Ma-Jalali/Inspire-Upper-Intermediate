-- Student accounts: sign-in, attendance and weekly scores.
--
-- Everything here is private. Row-level security is on and there are no policies,
-- so the app's public key can read none of it. Only the `account` edge function
-- (service role) touches these tables. Passwords are stored as PBKDF2 hashes only;
-- the readable password lives in the teacher's Google Sheet.

create table if not exists public.acct_students (
  username     text primary key,
  name         text not null,
  email        text not null unique,
  pass_hash    text,                     -- pbkdf2$<iterations>$<salt b64>$<hash b64>
  start_date   date,                     -- first day the student counts for attendance
  end_date     date,                     -- last day (finished, graduated, moved level); null = still studying
  absences     jsonb not null default '{}'::jsonb,  -- {"2026-11-03": 1.5, ...} hours absent per class day
  leave_days   jsonb not null default '[]'::jsonb,  -- ["2026-11-10", ...] days the school excused (shaded cells)
  scores       jsonb not null default '[]'::jsonb,  -- [{"label":"Week 1","score":18,"max":20}, ...]
  note         text,
  fail_count   int not null default 0,
  locked_until timestamptz,
  last_login   timestamptz,
  synced_at    timestamptz not null default now()
);
comment on table public.acct_students is 'Private: student accounts synced from the teacher''s Google Sheet. No RLS policies on purpose: only the account edge function (service role) reads it.';

create table if not exists public.acct_sessions (
  token_hash text primary key,           -- sha256 of the token the phone keeps
  username   text not null references public.acct_students(username) on delete cascade on update cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists acct_sessions_user on public.acct_sessions(username);
comment on table public.acct_sessions is 'Private: sign-in sessions. No RLS policies on purpose.';

create table if not exists public.acct_config (
  id    text primary key,                -- 'class' (calendar settings) or 'sync-secret'
  value jsonb not null
);
comment on table public.acct_config is 'Private: class calendar settings and the Google Sheet sync secret. No RLS policies on purpose.';

alter table public.acct_students enable row level security;
alter table public.acct_sessions enable row level security;
alter table public.acct_config  enable row level security;

revoke all on public.acct_students from anon, authenticated;
revoke all on public.acct_sessions from anon, authenticated;
revoke all on public.acct_config  from anon, authenticated;

-- v138: birthday (month and day only, "MM-DD") for the happy-birthday card in the app
alter table public.acct_students add column if not exists birthday text;

-- v140: preferred name or nickname (e.g. "Janey"), used to greet the student in the app
alter table public.acct_students add column if not exists preferred text;

-- v141: the student's own picture in the app: a built-in avatar ("e:<emoji>:<colour>"), their initial
-- in a colour ("i:<colour>"), or a small square photo they chose (a data: URL, about 30 KB)
alter table public.acct_students add column if not exists avatar text;

-- Monthly reports the teacher shares from the dashboard (Class tab > Reports > Share with student).
-- One row per student and month. data holds the report exactly as shared: scores by week, the ten
-- ratings, strengths, areas to improve and the teacher's note. Students read only their own rows,
-- through the account function (RLS on, no policies, like the other acct_ tables).
create table if not exists acct_reports (
  id bigserial primary key,
  username text not null,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  data jsonb not null,
  shared_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (username, month)
);
create index if not exists acct_reports_user on acct_reports (username, month desc);
alter table acct_reports enable row level security;

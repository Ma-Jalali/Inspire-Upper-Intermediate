-- Ideas students send from "My account" (Me tab). The register's sync copies new ones into its Ideas tab.
create table if not exists acct_ideas (
  id bigint generated always as identity primary key,
  username text not null,
  name text,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists acct_ideas_user on acct_ideas (username, created_at desc);
alter table acct_ideas enable row level security;   -- no policies: only the account function (service role) can read or write

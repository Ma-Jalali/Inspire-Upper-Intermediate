-- Messages from the teacher, written in the register's Messages tab. to_user = null means the whole class.
-- ref is the register row's own id, so the tab stays the one place messages are edited or removed.
create table if not exists acct_msgs (
  id bigserial primary key,
  ref text not null unique,
  to_user text,
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  pushed boolean not null default false
);
-- who has read which message (shown back in the register as "Seen")
create table if not exists acct_msg_seen (
  msg_id bigint not null references acct_msgs(id) on delete cascade,
  username text not null,
  seen_at timestamptz not null default now(),
  primary key (msg_id, username)
);
alter table acct_msgs enable row level security;
alter table acct_msg_seen enable row level security;

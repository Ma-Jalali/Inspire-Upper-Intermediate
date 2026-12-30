-- The words of songs, added by the teacher. Private: only the songs edge function (service role) reads this, for signed-in students.
create table if not exists public.song_words (
  id text primary key,
  unit int not null,
  words text not null default '',
  timed text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.song_words enable row level security;
revoke all on public.song_words from anon, authenticated;
comment on table public.song_words is 'Private: song words. No RLS policies on purpose: only the songs edge function (service role) reads it.';

-- The teacher's own account, step 1 of 2. Adds things only; nothing that works today stops working.
-- Step 2 (20270101_teacher_only_writes.sql) closes the open access and must wait until the app that signs in is live.

-- Who the teacher is. Private: no policies on purpose, only is_teacher() and the edge function read it.
create table if not exists public.teachers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.teachers enable row level security;
revoke all on public.teachers from anon, authenticated;

-- Being signed in is not enough (anyone may be able to sign up): the account must be in the table above.
create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teachers where user_id = (select auth.uid()))
$$;
revoke all on function public.is_teacher() from public;
grant execute on function public.is_teacher() to anon, authenticated, service_role;

drop policy if exists "teacher writes app_storage" on public.app_storage;
create policy "teacher writes app_storage" on public.app_storage for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));
drop policy if exists "teacher writes class-media" on storage.objects;
create policy "teacher writes class-media" on storage.objects for all to authenticated
  using (bucket_id = 'class-media' and (select public.is_teacher())) with check (bucket_id = 'class-media' and (select public.is_teacher()));

-- The private link that lets the teacher choose a password. acct_config 'teacher' = {"email"},
-- 'teacher-setup' = {"hash","until"}: the link works once, and only its hash is kept.
create or replace function public.teacher_link_take(hash_ text) returns jsonb
language sql set search_path = '' as $$
  delete from public.acct_config where id = 'teacher-setup' and value->>'hash' = hash_ and (value->>'until')::timestamptz > now() returning value
$$;
-- After the password is set: exactly this account is the teacher, and every older sign-in ends.
create or replace function public.teacher_set(user_ uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.teachers where user_id <> user_;
  insert into public.teachers(user_id) values (user_) on conflict do nothing;
  delete from auth.sessions where user_id = user_;
end $$;
create or replace function public.teacher_find(email_ text) returns uuid
language sql stable security definer set search_path = '' as $$ select id from auth.users where lower(email) = lower(email_) limit 1 $$;

-- Messages, from the teacher's side. In acct_chat the teacher is sender null; in acct_chat_seen username ''.
create or replace function public.acct_tchat_rooms() returns table(room text, kind text, name text, people jsonb, since timestamptz)
language sql stable set search_path = 'public' as $$
  select 's:'||s.username, 'student', s.name, null::jsonb, '-infinity'::timestamptz from acct_students s where exists (select 1 from acct_chat c where c.room = 's:'||s.username)
  union all
  select 'g:'||g.id, 'group', g.name, (select jsonb_agg(split_part(s.name,' ',1) order by s.name) from acct_students s where g.members ? s.username), '-infinity'::timestamptz from acct_groups g where g.closed_at is null
$$;
create or replace function public.acct_tchat_list(after_id bigint default 0) returns jsonb
language sql stable set search_path = 'public' as $$
  with r as (select * from acct_tchat_rooms()),
  m as (select * from (select c.*, row_number() over (partition by c.room order by c.id desc) n from acct_chat c join r on r.room = c.room where c.id > coalesce(after_id,0)) x where n <= 60 order by id desc limit 400)
  select jsonb_build_object('on', true, 'me', 'teacher', 'sig', acct_chat_sig_all(),
    'rooms', coalesce((select jsonb_agg(jsonb_build_object('id', r.room, 'kind', r.kind, 'name', r.name, 'people', r.people,
        'seenTo', case when r.kind = 'student' then coalesce((select last_id from acct_chat_seen z where z.room = r.room and z.username = substr(r.room,3)),0) end,
        'count', (select count(*) from acct_chat c where c.room = r.room),
        'new', (select count(*) from acct_chat c where c.room = r.room and c.sender is not null and c.id > coalesce((select last_id from acct_chat_seen z where z.room = r.room and z.username = ''),0)))
        order by (select max(id) from acct_chat c where c.room = r.room) desc nulls last) from r), '[]'::jsonb),
    'msgs', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'room', m.room, 'from', case when m.sender is null then 'me' else coalesce((select split_part(s.name,' ',1) from acct_students s where s.username = m.sender),'A student') end,
        'text', m.text, 'at', m.created_at,
        'file', (select jsonb_build_object('id', f.id, 'name', f.name, 'mime', f.mime, 'size', f.size, 'w', f.w, 'h', f.h) from acct_files f where f.id = m.file_id)) order by m.id) from m), '[]'::jsonb))
$$;
create or replace function public.acct_tchat_send(room_ text, text_ text, ref_ text, f jsonb default null) returns jsonb
language plpgsql set search_path = 'public' as $$
declare t text := btrim(coalesce(text_,'')); fid bigint; mid bigint; old bigint;
begin
  if not exists (select 1 from acct_tchat_rooms() r where r.room = room_) then return jsonb_build_object('error','This conversation isn''t here any more.','status',404); end if;
  if t = '' and f is null then return jsonb_build_object('error','Write something first.','status',400); end if;
  if length(t) > 2000 then return jsonb_build_object('error','That message is too long.','status',400); end if;
  perform pg_advisory_xact_lock(hashtext('acct_chat:'));
  if ref_ is not null then select id into old from acct_chat where room = room_ and sender is null and ref = ref_; if old is not null then return jsonb_build_object('id', old); end if; end if;
  if f is not null then
    insert into acct_files(owner,name,mime,size,w,h,data) values (null, left(f->>'name',90), f->>'mime', (f->>'size')::int, (f->>'w')::int, (f->>'h')::int, f->>'data') returning id into fid;
  end if;
  insert into acct_chat(room,sender,text,file_id,ref,via) values (room_, null, t, fid, ref_, 'app') returning id into mid;
  return jsonb_build_object('id', mid);
end $$;
create or replace function public.acct_tchat_read(room_ text, id_ bigint) returns jsonb
language plpgsql set search_path = 'public' as $$
begin
  if exists (select 1 from acct_tchat_rooms() r where r.room = room_) then
    insert into acct_chat_seen(room,username,last_id) values (room_, '', least(id_, (select coalesce(max(id),0) from acct_chat where room = room_)))
    on conflict (room,username) do update set last_id = greatest(acct_chat_seen.last_id, excluded.last_id), seen_at = now();
  end if; return jsonb_build_object('ok', true);
end $$;
create or replace function public.acct_tchat_file(id_ bigint) returns jsonb
language sql stable set search_path = 'public' as $$
  select jsonb_build_object('name', f.name, 'mime', f.mime, 'data', f.data) from acct_files f where f.id = id_ and f.ready and exists (select 1 from acct_chat c where c.file_id = f.id)
$$;

-- Only the edge functions (service role) call these.
do $$ declare fn text; begin
  foreach fn in array array['teacher_link_take(text)','teacher_set(uuid)','teacher_find(text)','acct_tchat_rooms()','acct_tchat_list(bigint)','acct_tchat_send(text,text,text,jsonb)','acct_tchat_read(text,bigint)','acct_tchat_file(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', fn);
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
end $$;

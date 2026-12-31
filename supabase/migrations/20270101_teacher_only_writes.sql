-- The teacher's own account, step 2 of 2: closes the open access.
-- Run ONLY after the app with "Teacher sign in" is live and the teacher has signed in once.
-- From here the public key in the page can read, and can write only what students write.

-- What a student's phone may write: exit tickets, progress, reminders, duels, live-quiz answers and the class blog.
-- Never the course (page-tree, its backups, extra-*, img-*), the live quiz itself (live:session) or the book's sample post.
create or replace function public.student_key(k text) returns boolean
language sql immutable set search_path = '' as $$
  select k ~ '^(exit:[\w-]{1,64}:[\w-]{1,64}|prog:[\w-]{1,64}|push:[\w-]{1,64}|duel:[\w-]{1,64}(:r:[\w-]{1,64})?|live:[\w-]{1,64}:(j:[\w-]{1,64}|a:\d{1,3}:[\w-]{1,64})|blog:[\w-]{1,64}:(p:[\w-]{1,64}|[crk]:[\w-]{1,64}:[\w-]{1,64}))$'
    and k !~ '^blog:[^:]+:p:sample$'
$$;
grant execute on function public.student_key(text) to anon, authenticated, service_role;

drop policy if exists "public write app_storage" on public.app_storage;
drop policy if exists "public update app_storage" on public.app_storage;
drop policy if exists "public delete app_storage" on public.app_storage;
drop policy if exists "students add" on public.app_storage;
drop policy if exists "students change" on public.app_storage;
drop policy if exists "students delete" on public.app_storage;
create policy "students add" on public.app_storage for insert to anon, authenticated
  with check (public.student_key(key) and length(value::text) < 60000);
create policy "students change" on public.app_storage for update to anon, authenticated
  using (public.student_key(key)) with check (public.student_key(key) and length(value::text) < 60000);
-- the app only ever deletes a student's own blog post, comment, reaction or clap
create policy "students delete" on public.app_storage for delete to anon, authenticated
  using (public.student_key(key) and key like 'blog:%');
revoke truncate, trigger, references on public.app_storage from anon, authenticated;

-- Pictures and videos: students may only put the photo of a blog post
drop policy if exists "public upload class-media" on storage.objects;
drop policy if exists "public update class-media" on storage.objects;
drop policy if exists "public delete class-media" on storage.objects;
drop policy if exists "students blog photo add" on storage.objects;
drop policy if exists "students blog photo change" on storage.objects;
drop policy if exists "students blog photo delete" on storage.objects;
create policy "students blog photo add" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'class-media' and name ~ '^images/blog/[\w-]{1,64}/[\w-]{1,64}\.jpg$');
create policy "students blog photo change" on storage.objects for update to anon, authenticated
  using (bucket_id = 'class-media' and name ~ '^images/blog/[\w-]{1,64}/[\w-]{1,64}\.jpg$') with check (bucket_id = 'class-media' and name ~ '^images/blog/[\w-]{1,64}/[\w-]{1,64}\.jpg$');
create policy "students blog photo delete" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'class-media' and name ~ '^images/blog/[\w-]{1,64}/[\w-]{1,64}\.jpg$');

-- The 'inspire-audio' relay (supabase/functions/inspire-audio) serves a Google Drive recording only if its file id
-- appears in the course's saved content, so it cannot be used as an open Drive proxy. Backups of the page tree are
-- skipped (they only repeat the live copy). Only the relay (service role) may call this.
create or replace function public.audio_file_allowed(fid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select fid ~ '^[A-Za-z0-9_-]{10,100}$' and exists (
    select 1 from public.app_storage
    where key not like '%backup%' and strpos(value::text, fid) > 0
  );
$$;
revoke all on function public.audio_file_allowed(text) from public, anon, authenticated;
grant execute on function public.audio_file_allowed(text) to service_role;

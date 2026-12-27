-- Enable Supabase Realtime for application data used by the app-wide sync channel.
-- Existing tables already in the publication are left untouched.
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'supabase_realtime publication is not available; skipping';
    return;
  end if;

  foreach t in array array[
    'events',
    'event_members',
    'event_plans',
    'polls',
    'poll_options',
    'poll_votes',
    'notifications'
  ] loop
    if to_regclass(format('public.%I', t)) is not null
       and not exists (
         select 1
         from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = t
       ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

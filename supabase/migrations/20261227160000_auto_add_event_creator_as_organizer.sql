-- Every event creator must become an active organizer automatically.
-- A trigger avoids a client-side second insert being blocked by membership RLS
-- and keeps event + organizer membership creation atomic.
begin;

create or replace function private.add_event_creator_as_organizer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.event_members (event_id, user_id, role, status)
  values (
    new.id,
    new.creator_id,
    'organizer'::public.member_role,
    'joined'::public.member_status
  )
  on conflict (event_id, user_id) do nothing;

  return new;
end;
$function$;

revoke all on function private.add_event_creator_as_organizer() from public, anon, authenticated;

drop trigger if exists events_add_creator_as_organizer on public.events;
create trigger events_add_creator_as_organizer
after insert on public.events
for each row
execute function private.add_event_creator_as_organizer();

-- Repair older events where the creator row was never created.
insert into public.event_members (event_id, user_id, role, status)
select e.id, e.creator_id, 'organizer'::public.member_role, 'joined'::public.member_status
from public.events e
where not exists (
  select 1 from public.event_members em
  where em.event_id = e.id and em.user_id = e.creator_id
)
on conflict (event_id, user_id) do nothing;

commit;

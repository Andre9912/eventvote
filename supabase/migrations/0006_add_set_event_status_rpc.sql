-- Add the event status RPC used by the web client.
-- SECURITY INVOKER keeps the caller's RLS permissions in force.
begin;

create or replace function public.set_event_status(
  p_event_id uuid,
  p_status public.event_status
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_status is null then
    raise exception 'Event status is required';
  end if;

  if not public.is_event_organizer(p_event_id) then
    raise exception 'Only the event organizer can change its status';
  end if;

  update public.events
  set status = p_status,
      updated_at = now()
  where id = p_event_id;

  if not found then
    raise exception 'Event not found';
  end if;
end;
$$;

revoke all on function public.set_event_status(uuid, public.event_status) from public;
grant execute on function public.set_event_status(uuid, public.event_status) to authenticated;

commit;

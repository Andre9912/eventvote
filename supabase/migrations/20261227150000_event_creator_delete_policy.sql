-- Allow the original event creator to remove their event even if they are no longer
-- an active member (for example, after transferring organizer rights and leaving).
-- Current organizers retain the existing permission.
begin;

drop policy if exists "Organizers delete events" on public.events;

create policy "Organizers or creators delete events"
on public.events
for delete
to authenticated
using (
  creator_id = (select auth.uid())
  or public.is_event_organizer(id)
);

commit;

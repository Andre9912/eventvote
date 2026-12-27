-- The original public.on_event_created trigger already creates both
-- organizer membership and the initial event plan. Remove the redundant
-- private trigger added during the repair; keep the creator-delete policy.
begin;
drop trigger if exists events_add_creator_as_organizer on public.events;
drop function if exists private.add_event_creator_as_organizer();
commit;

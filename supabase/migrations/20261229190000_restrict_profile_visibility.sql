-- Restrict profile visibility to the account owner and people in shared joined events.
drop policy if exists "Profiles are visible to signed-in users" on public.profiles;

create policy "Users and shared event members can view profiles"
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1
    from public.event_members as viewer
    join public.event_members as target
      on target.event_id = viewer.event_id
    where viewer.user_id = (select auth.uid())
      and viewer.status = 'joined'
      and target.user_id = profiles.id
      and target.status = 'joined'
  )
);

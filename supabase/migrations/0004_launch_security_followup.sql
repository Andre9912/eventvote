-- Launch security follow-up for migration 0002/0003. Review and test in staging.
begin;

-- Users may leave their own membership, but cannot self-promote or edit another member.
drop policy if exists "Organizers manage event membership" on public.event_members;
create policy "Organizers manage event membership"
on public.event_members for all to authenticated
using (public.is_event_organizer(event_id))
with check (public.is_event_organizer(event_id));
create policy "Members can leave their own event"
on public.event_members for update to authenticated
using (user_id=(select auth.uid()) and status='joined' and role='member')
with check (user_id=(select auth.uid()) and status='left' and role='member');

-- Former members can rejoin only through invitation RPC, not direct status edits.
drop policy if exists "Members can leave their own event" on public.event_members;
create policy "Members can leave their own event"
on public.event_members for update to authenticated
using (user_id=(select auth.uid()) and status='joined' and role='member')
with check (user_id=(select auth.uid()) and status='left' and role='member');

-- Prevent event creator from being deleted with orphaned events; account deletion uses server-side cascade.
alter table public.events drop constraint if exists events_creator_id_fkey;
alter table public.events add constraint events_creator_id_fkey
foreign key (creator_id) references public.profiles(id) on delete cascade;

-- Close overdue polls lazily in result RPC so UI and aggregate access agree.
create or replace function public.get_poll_results(p_poll_id uuid)
returns table(option_id uuid, option_label text, vote_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare v_poll public.polls%rowtype;
begin
 select * into v_poll from public.polls where id=p_poll_id for update;
 if not found or not public.is_event_member(v_poll.event_id) then raise exception 'Poll access denied'; end if;
 if v_poll.status='open' and v_poll.closes_at is not null and v_poll.closes_at<=now() then
   update public.polls set status='closed',closed_at=now(),updated_at=now() where id=p_poll_id;
   v_poll.status:='closed';
 end if;
 if v_poll.status='open' and v_poll.results_visible_before_close=false then raise exception 'Results hidden until poll closes'; end if;
 return query select po.id,po.label,count(pv.id)
 from public.poll_options po left join public.poll_votes pv on pv.option_id=po.id and pv.poll_id=p_poll_id
 where po.poll_id=p_poll_id group by po.id,po.label,po.position order by po.position;
end;
$$;
revoke all on function public.get_poll_results(uuid) from public;
grant execute on function public.get_poll_results(uuid) to authenticated;

commit;

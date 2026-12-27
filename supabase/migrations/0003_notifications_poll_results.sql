-- Poll closure and privacy-preserving aggregate results.
-- Existing production project already owns push_subscriptions and notification triggers.
-- Keep this migration limited to the two missing RPCs to avoid duplicate notifications.
begin;

create or replace function public.get_poll_results(p_poll_id uuid)
returns table(option_id uuid, option_label text, vote_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_poll from public.polls where id=p_poll_id;
  if not found or not public.is_event_member(v_poll.event_id) then
    raise exception 'Poll access denied';
  end if;
  if v_poll.status='open'
     and (v_poll.closes_at is null or v_poll.closes_at > now())
     and v_poll.results_visible_before_close=false then
    raise exception 'Results hidden until poll closes';
  end if;
  return query
    select po.id,po.label,count(pv.id)
    from public.poll_options po
    left join public.poll_votes pv on pv.option_id=po.id and pv.poll_id=p_poll_id
    where po.poll_id=p_poll_id
    group by po.id,po.label,po.position
    order by po.position;
end;
$$;
revoke all on function public.get_poll_results(uuid) from public;
grant execute on function public.get_poll_results(uuid) to authenticated;

create or replace function public.close_event_poll(p_poll_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_poll from public.polls where id=p_poll_id for update;
  if not found then raise exception 'Poll not found'; end if;
  if not public.is_event_organizer(v_poll.event_id)
     and v_poll.created_by is distinct from v_uid then
    raise exception 'Organizer or poll creator required';
  end if;
  update public.polls set status='closed',closed_at=now(),updated_at=now()
  where id=p_poll_id and status='open';
end;
$$;
revoke all on function public.close_event_poll(uuid) from public;
grant execute on function public.close_event_poll(uuid) to authenticated;

commit;

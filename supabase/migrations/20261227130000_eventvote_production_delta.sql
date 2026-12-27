-- EventVote production delta.
-- This is the only migration intended for the existing timestamped production DB.
-- It deliberately does not replay the repository's 0001-0007 bootstrap history.
begin;

-- Fail closed if this delta is pointed at a database missing the audited schema.
do $$
declare
  t text;
begin
  foreach t in array array[
    'events','event_members','event_plans','polls',
    'poll_options','poll_votes','notifications','invitations'
  ] loop
    if to_regclass(format('public.%I', t)) is null then
      raise exception 'EventVote launch delta: required table public.% is missing', t;
    end if;
  end loop;

  if not exists (select 1 from pg_type ty join pg_namespace ns on ns.oid=ty.typnamespace
                 where ns.nspname='public' and ty.typname='event_status') then
    raise exception 'EventVote launch delta: public.event_status is missing';
  end if;
end $$;

-- Privacy-preserving aggregate results. The function returns counts only,
-- never voter identities, and enforces membership + the configured close rule.
create or replace function public.get_poll_results(p_poll_id uuid)
returns table(option_id uuid, option_label text, vote_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_poll
  from public.polls
  where id = p_poll_id;

  if not found or not public.is_event_member(v_poll.event_id) then
    raise exception 'Poll access denied';
  end if;

  if v_poll.status = 'open'
     and (v_poll.closes_at is null or v_poll.closes_at > now())
     and v_poll.results_visible_before_close = false then
    raise exception 'Results hidden until poll closes';
  end if;

  return query
    select po.id, po.label, count(pv.id)
    from public.poll_options po
    left join public.poll_votes pv
      on pv.option_id = po.id
     and pv.poll_id = p_poll_id
    where po.poll_id = p_poll_id
    group by po.id, po.label, po.position
    order by po.position;
end;
$$;
revoke all on function public.get_poll_results(uuid) from public;
grant execute on function public.get_poll_results(uuid) to authenticated;

-- The poll creator or event organizer may close a poll.
create or replace function public.close_event_poll(p_poll_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_poll
  from public.polls
  where id = p_poll_id
  for update;

  if not found then
    raise exception 'Poll not found';
  end if;

  if not public.is_event_organizer(v_poll.event_id)
     and v_poll.created_by is distinct from v_uid then
    raise exception 'Organizer or poll creator required';
  end if;

  update public.polls
  set status = 'closed',
      closed_at = coalesce(closed_at, now()),
      updated_at = now()
  where id = p_poll_id
    and status = 'open';
end;
$$;
revoke all on function public.close_event_poll(uuid) from public;
grant execute on function public.close_event_poll(uuid) to authenticated;

-- Keep status changes under the caller's RLS context.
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
  v_uid uuid := (select auth.uid());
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

-- Repeat invitation acceptance is idempotent and restores archived membership.
create or replace function public.accept_event_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations%rowtype;
  v_user uuid := (select auth.uid());
  v_changed integer := 0;
begin
  if v_user is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_INVITATION';
  end if;

  select * into v_inv
  from public.invitations
  where token_hash = p_token_hash
  for update;

  if not found
     or v_inv.revoked_at is not null
     or (v_inv.expires_at is not null and v_inv.expires_at <= now()) then
    raise exception 'INVITATION_UNAVAILABLE';
  end if;

  if exists (
    select 1
    from public.event_members
    where event_id = v_inv.event_id
      and user_id = v_user
      and status = 'joined'
  ) then
    update public.event_members
    set archived_at = null
    where event_id = v_inv.event_id
      and user_id = v_user
      and status = 'joined'
      and archived_at is not null;
    return v_inv.event_id;
  end if;

  if v_inv.max_uses is not null and v_inv.uses_count >= v_inv.max_uses then
    raise exception 'INVITATION_UNAVAILABLE';
  end if;

  insert into public.event_members(event_id,user_id,role,status,joined_at,archived_at)
  values(v_inv.event_id,v_user,'member','joined',now(),null)
  on conflict(event_id,user_id) do update
    set status='joined',
        joined_at=now(),
        archived_at=null
    where public.event_members.status in ('left','invited');

  get diagnostics v_changed = row_count;
  if v_changed > 0 then
    update public.invitations
    set uses_count = uses_count + 1
    where id = v_inv.id;
  end if;

  return v_inv.event_id;
end;
$$;
revoke all on function public.accept_event_invitation(text) from public;
grant execute on function public.accept_event_invitation(text) to authenticated;

-- Add only the app tables that the client subscribes to. Existing publication
-- entries (messages and reactions) remain untouched.
do $$
declare
  t text;
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'supabase_realtime publication is missing';
  end if;

  foreach t in array array[
    'events','event_members','event_plans','polls',
    'poll_options','poll_votes','notifications'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

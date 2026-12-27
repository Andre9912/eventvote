-- EventVote launch hardening migration
-- Apply only after reviewing against the target Supabase project and testing on staging.
begin;

-- Keep planning/status and shared plan mutations organizer-only at the database layer.
drop policy if exists "Organizers update events" on public.events;
create policy "Organizers update events"
on public.events for update to authenticated
using (public.is_event_organizer(id))
with check (public.is_event_organizer(id));

drop policy if exists "Organizers manage event plans" on public.event_plans;
create policy "Organizers manage event plans"
on public.event_plans for all to authenticated
using (public.is_event_organizer(event_id))
with check (public.is_event_organizer(event_id));

-- Atomic invite redemption: token is stored as SHA-256, usage is incremented only
-- after checks pass, and former members are reactivated instead of duplicating rows.
create or replace function public.redeem_event_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations%rowtype;
  v_event_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_token is null or length(p_token) < 24 or length(p_token) > 256 then
    raise exception 'Invalid invitation';
  end if;

  select * into v_inv
  from public.invitations
  where token_hash = encode(digest(p_token, 'sha256'), 'hex')
  for update;

  if not found or v_inv.revoked_at is not null
     or (v_inv.expires_at is not null and v_inv.expires_at <= now())
     or (v_inv.max_uses is not null and v_inv.uses_count >= v_inv.max_uses) then
    raise exception 'Invitation is invalid, expired or exhausted';
  end if;

  v_event_id := v_inv.event_id;

  insert into public.event_members(event_id,user_id,role,status,joined_at)
  values(v_event_id,v_uid,'member','joined',now())
  on conflict(event_id,user_id) do update
    set status='joined', joined_at=now()
    where public.event_members.status='left';

  update public.invitations
  set uses_count = uses_count + 1
  where id = v_inv.id;

  insert into public.notifications(user_id,event_id,kind,title,body)
  values(v_uid,v_event_id,'invitation_accepted','Ты присоединился к событию','Приглашение принято.');

  return v_event_id;
end;
$$;

revoke all on function public.redeem_event_invitation(text) from public;
grant execute on function public.redeem_event_invitation(text) to authenticated;

-- Organizer-only state transitions; never trust a client-side status badge.
create or replace function public.set_event_status(p_event_id uuid, p_status public.event_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'Organizer role required';
  end if;
  update public.events set status=p_status, updated_at=now() where id=p_event_id;
  if not found then raise exception 'Event not found'; end if;
end;
$$;
revoke all on function public.set_event_status(uuid, public.event_status) from public;
grant execute on function public.set_event_status(uuid, public.event_status) to authenticated;

-- Explicitly remove member self-insert/update paths if older project policies allowed them.
drop policy if exists "Members can rejoin events" on public.event_members;
drop policy if exists "Users manage own membership" on public.event_members;

commit;

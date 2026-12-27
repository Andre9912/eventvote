-- Make invitation acceptance idempotent and restore archived memberships.
-- This is intentionally a focused follow-up to the production invite RPC.
begin;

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

  -- Reopening an invitation for an existing member must not consume a use.
  -- It also restores a locally archived event when the user follows the link.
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

commit;

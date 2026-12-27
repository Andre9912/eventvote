-- Make invitation redemption idempotent for existing members.
-- A valid link must not consume one of its limited uses when the user is already joined.
begin;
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
  v_changed integer := 0;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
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
    where public.event_members.status in ('left','invited');

  get diagnostics v_changed = row_count;
  if v_changed > 0 then
    update public.invitations set uses_count=uses_count+1 where id=v_inv.id;
    insert into public.notifications(user_id,event_id,kind,title,body)
    values(v_uid,v_event_id,'invitation_accepted','Ты присоединился к событию','Приглашение принято.');
  end if;

  return v_event_id;
end;
$$;
revoke all on function public.redeem_event_invitation(text) from public;
grant execute on function public.redeem_event_invitation(text) to authenticated;
commit;

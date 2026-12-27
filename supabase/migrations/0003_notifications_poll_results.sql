-- EventVote notification triggers and anonymous poll aggregates
begin;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "Users manage their push subscriptions" on public.push_subscriptions;
create policy "Users manage their push subscriptions"
on public.push_subscriptions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create or replace function public.get_poll_results(p_poll_id uuid)
returns table(option_id uuid, option_label text, vote_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
begin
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
declare v_poll public.polls%rowtype;
begin
  select * into v_poll from public.polls where id=p_poll_id for update;
  if not found then raise exception 'Poll not found'; end if;
  if not public.is_event_organizer(v_poll.event_id) and v_poll.created_by <> auth.uid() then
    raise exception 'Organizer or poll creator required';
  end if;
  update public.polls set status='closed',closed_at=now(),updated_at=now()
  where id=p_poll_id and status='open';
end;
$$;
revoke all on function public.close_event_poll(uuid) from public;
grant execute on function public.close_event_poll(uuid) to authenticated;

create or replace function public.notify_event_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_event_id uuid; v_actor uuid; v_title text; v_body text; v_kind text;
begin
  if tg_table_name='messages' then
    v_event_id:=new.event_id;v_actor:=new.sender_id;v_kind:='new_message';v_title:='Новое сообщение';v_body:='В чате события появилось сообщение.';
  elsif tg_table_name='polls' then
    v_event_id:=new.event_id;v_actor:=new.created_by;v_kind:='new_poll';v_title:='Новое голосование';v_body:=new.title;
  else
    return new;
  end if;
  insert into public.notifications(user_id,event_id,kind,title,body)
  select em.user_id,v_event_id,v_kind,v_title,left(v_body,500)
  from public.event_members em
  where em.event_id=v_event_id and em.status='joined' and em.user_id<>v_actor;
  return new;
end;
$$;
drop trigger if exists notify_members_on_message on public.messages;
create trigger notify_members_on_message after insert on public.messages
for each row execute function public.notify_event_members();
drop trigger if exists notify_members_on_poll on public.polls;
create trigger notify_members_on_poll after insert on public.polls
for each row execute function public.notify_event_members();

commit;

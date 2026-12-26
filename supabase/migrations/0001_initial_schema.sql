-- EventVote 2.0: initial PostgreSQL schema
-- Apply with Supabase CLI: supabase db push
begin;

create extension if not exists pgcrypto;

create type public.event_status as enum ('planning', 'confirmed', 'completed', 'cancelled');
create type public.member_role as enum ('organizer', 'member');
create type public.member_status as enum ('invited', 'joined', 'left');
create type public.poll_status as enum ('open', 'closed', 'cancelled');
create type public.poll_kind as enum ('date', 'time', 'place', 'budget', 'format', 'custom');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default 'Пользователь',
  avatar_url text,
  bio text check (char_length(bio) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username is null or username ~ '^[a-zA-Z0-9_]{3,24}$')
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text,
  status public.event_status not null default 'planning',
  is_private boolean not null default true,
  timezone text not null default 'Europe/Moscow',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.event_members (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'member',
  status public.member_status not null default 'joined',
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references public.profiles(id) on delete restrict,
  expires_at timestamptz,
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  content text not null check (char_length(content) between 1 and 4000),
  reply_to_id uuid references public.messages(id) on delete set null,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (char_length(reaction) between 1 and 32),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, reaction)
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 240),
  kind public.poll_kind not null default 'custom',
  status public.poll_status not null default 'open',
  multiple_choice boolean not null default false,
  is_anonymous boolean not null default false,
  results_visible_before_close boolean not null default true,
  closes_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 300),
  details jsonb not null default '{}'::jsonb,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (poll_id, option_id, user_id)
);

-- Serialize vote writes per poll and enforce poll/option consistency.
-- This also prevents multiple selections in single-choice polls under concurrency.
create or replace function public.validate_poll_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
  v_option_poll_id uuid;
begin
  select * into v_poll
  from public.polls
  where id = new.poll_id
  for update;

  if not found or v_poll.status <> 'open'
     or (v_poll.closes_at is not null and v_poll.closes_at <= now()) then
    raise exception 'This poll is not open';
  end if;

  select poll_id into v_option_poll_id
  from public.poll_options
  where id = new.option_id;

  if v_option_poll_id is distinct from new.poll_id then
    raise exception 'Option does not belong to this poll';
  end if;

  if not v_poll.multiple_choice and exists (
    select 1 from public.poll_votes pv
    where pv.poll_id = new.poll_id
      and pv.user_id = new.user_id
      and pv.id is distinct from new.id
  ) then
    raise exception 'Only one option may be selected in this poll';
  end if;

  return new;
end;
$$;

create trigger validate_poll_vote_before_write
before insert or update on public.poll_votes
for each row execute function public.validate_poll_vote();

create table public.event_plans (
  event_id uuid primary key references public.events(id) on delete cascade,
  event_date date,
  start_time time,
  end_time time,
  place_name text,
  place_address text,
  budget_per_person numeric(12,2) check (budget_per_person is null or budget_per_person >= 0),
  format text,
  confirmed_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  kind text not null,
  title text not null check (char_length(title) <= 160),
  body text not null default '' check (char_length(body) <= 500),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index events_creator_created_idx on public.events (creator_id, created_at desc);
create index event_members_user_status_idx on public.event_members (user_id, status);
create index invitations_event_idx on public.invitations (event_id);
create index messages_event_created_idx on public.messages (event_id, created_at desc);
create index polls_event_created_idx on public.polls (event_id, created_at desc);
create index poll_options_poll_position_idx on public.poll_options (poll_id, position);
create index poll_votes_poll_idx on public.poll_votes (poll_id);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- SECURITY DEFINER helpers avoid recursive RLS checks on event_members.
create or replace function public.is_event_member(p_event_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_members em
    where em.event_id = p_event_id
      and em.user_id = (select auth.uid())
      and em.status = 'joined'
  );
$$;

create or replace function public.is_event_organizer(p_event_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_members em
    where em.event_id = p_event_id
      and em.user_id = (select auth.uid())
      and em.role = 'organizer'
      and em.status = 'joined'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Пользователь')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.add_event_creator_as_organizer()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.event_members (event_id, user_id, role, status, joined_at)
  values (new.id, new.creator_id, 'organizer', 'joined', now())
  on conflict (event_id, user_id) do nothing;
  insert into public.event_plans (event_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_event_created
  after insert on public.events
  for each row execute procedure public.add_event_creator_as_organizer();

-- RLS is enabled on every table containing application data.
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_members enable row level security;
alter table public.invitations enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.event_plans enable row level security;
alter table public.notifications enable row level security;

create policy "Profiles are visible to signed-in users"
on public.profiles for select to authenticated using (true);
create policy "Users update their own profile"
on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Members can view their events"
on public.events for select to authenticated using (public.is_event_member(id));
create policy "Signed-in users can create events"
on public.events for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "Organizers update events"
on public.events for update to authenticated using (public.is_event_organizer(id)) with check (public.is_event_organizer(id));
create policy "Organizers delete events"
on public.events for delete to authenticated using (public.is_event_organizer(id));

create policy "Members can view event membership"
on public.event_members for select to authenticated using (public.is_event_member(event_id));
create policy "Organizers manage event membership"
on public.event_members for all to authenticated
using (public.is_event_organizer(event_id))
with check (public.is_event_organizer(event_id));

create policy "Organizers manage invitations"
on public.invitations for all to authenticated
using (public.is_event_organizer(event_id))
with check (public.is_event_organizer(event_id));

create policy "Members can read messages"
on public.messages for select to authenticated using (public.is_event_member(event_id));
create policy "Members can send messages"
on public.messages for insert to authenticated
with check (sender_id = (select auth.uid()) and public.is_event_member(event_id));
create policy "Authors edit their messages"
on public.messages for update to authenticated
using (sender_id = (select auth.uid()) and public.is_event_member(event_id))
with check (sender_id = (select auth.uid()) and public.is_event_member(event_id));

create policy "Members can read reactions"
on public.message_reactions for select to authenticated
using (exists (select 1 from public.messages m where m.id = message_id and public.is_event_member(m.event_id)));
create policy "Members manage their reactions"
on public.message_reactions for all to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.messages m where m.id = message_id and public.is_event_member(m.event_id)))
with check (user_id = (select auth.uid()) and exists (select 1 from public.messages m where m.id = message_id and public.is_event_member(m.event_id)));

create policy "Members can view polls"
on public.polls for select to authenticated using (public.is_event_member(event_id));
create policy "Members can create polls"
on public.polls for insert to authenticated
with check (created_by = (select auth.uid()) and public.is_event_member(event_id));
create policy "Poll creators or organizers update polls"
on public.polls for update to authenticated
using (created_by = (select auth.uid()) or public.is_event_organizer(event_id))
with check (created_by = (select auth.uid()) or public.is_event_organizer(event_id));

create policy "Members can view poll options"
on public.poll_options for select to authenticated
using (exists (select 1 from public.polls p where p.id = poll_id and public.is_event_member(p.event_id)));
create policy "Poll creators or organizers manage options"
on public.poll_options for all to authenticated
using (exists (select 1 from public.polls p where p.id = poll_id and (p.created_by = (select auth.uid()) or public.is_event_organizer(p.event_id))))
with check (exists (select 1 from public.polls p where p.id = poll_id and (p.created_by = (select auth.uid()) or public.is_event_organizer(p.event_id))));

-- Individual votes are hidden for anonymous polls and while results are configured as hidden.
-- Aggregate results should be exposed through a separately authorized RPC.
create policy "Members can view permitted votes"
on public.poll_votes for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.polls p
    where p.id = poll_id
      and public.is_event_member(p.event_id)
      and p.is_anonymous = false
      and (p.results_visible_before_close = true or p.status <> 'open')
  )
);
create policy "Members can cast their own votes"
on public.poll_votes for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.polls p
    join public.poll_options po on po.poll_id = p.id
    where p.id = poll_id and po.id = option_id
      and p.status = 'open'
      and public.is_event_member(p.event_id)
  )
);
create policy "Users can change their own votes while poll is open"
on public.poll_votes for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.polls p
    where p.id = poll_id
      and p.status = 'open'
      and (p.closes_at is null or p.closes_at > now())
      and public.is_event_member(p.event_id)
  )
);

create policy "Members can view event plans"
on public.event_plans for select to authenticated using (public.is_event_member(event_id));
create policy "Organizers manage event plans"
on public.event_plans for all to authenticated
using (public.is_event_organizer(event_id))
with check (public.is_event_organizer(event_id));

create policy "Users view their notifications"
on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Users update their notifications"
on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

commit;

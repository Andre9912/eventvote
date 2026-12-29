-- Add indexes for foreign keys flagged by the Supabase performance advisor.
create index if not exists event_plans_confirmed_by_idx
  on public.event_plans (confirmed_by);
create index if not exists invitations_created_by_idx
  on public.invitations (created_by);
create index if not exists message_reactions_user_id_idx
  on public.message_reactions (user_id);
create index if not exists messages_reply_to_id_idx
  on public.messages (reply_to_id);
create index if not exists messages_sender_id_idx
  on public.messages (sender_id);
create index if not exists notifications_event_id_idx
  on public.notifications (event_id);
create index if not exists poll_votes_option_id_idx
  on public.poll_votes (option_id);
create index if not exists poll_votes_user_id_idx
  on public.poll_votes (user_id);
create index if not exists polls_created_by_idx
  on public.polls (created_by);

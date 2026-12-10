-- Log of the "unread chat messages" reminder emails sent from
-- /admin/chat-reminders (app/api/admin/chat-reminders).
--
-- It lets the admin page show who was already reminded (and decide who is due
-- another reminder), and it stops the tool from emailing the same teacher
-- twice within 24 hours, even if the send is triggered twice at once (two
-- tabs, double request).
--
-- Server-only, like the marketplace tables: RLS on, no policies, no grants
-- for anon/authenticated. The admin API route uses the service-role client.
--
-- Run by hand in the Supabase dashboard. Until it has run, the admin page
-- refuses to preview or send (it cannot check who was already reminded).

create table if not exists public.chat_reminder_log (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade, -- the teacher's own user id (teachers.user_id)
  -- claimed: reserved just before sending; sent: Resend accepted it;
  -- failed: Resend rejected it. 'claimed' and 'sent' rows count as a reminder
  -- (the admin page and claim_chat_reminder both look at them); 'failed' do not.
  status       text not null default 'claimed' check (status in ('claimed', 'sent', 'failed')),
  unread_count integer not null,
  created_at   timestamptz not null default now()
);

create index if not exists chat_reminder_log_user_idx
  on public.chat_reminder_log (user_id, created_at desc);

alter table public.chat_reminder_log enable row level security;
revoke all on public.chat_reminder_log from anon, authenticated;

-- Reserves a reminder for one teacher. Returns the new log row id, or null if
-- that teacher already has a 'claimed' or 'sent' reminder inside the window.
-- Whether a teacher is *due* another reminder (new unread messages since the
-- last one) is decided by the app; this function is only the race-safe guard.
-- Check and insert happen under a per-teacher advisory lock, so two
-- simultaneous calls cannot both get an id (same get-and-set idea as
-- should_notify_chat_message in 20260912_chat_notification_cooldown.sql).
-- Dropped first so this file also works if an earlier draft of it (with a
-- different parameter name) was already run.
drop function if exists public.claim_chat_reminder(uuid, integer, integer);

create function public.claim_chat_reminder(
  p_user_id uuid,
  p_unread_count integer,
  p_window_hours integer default 24
)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('chat_reminder:' || p_user_id::text));

  if exists (
    select 1 from public.chat_reminder_log
    where user_id = p_user_id
      and status in ('claimed', 'sent')
      and created_at > now() - make_interval(hours => p_window_hours)
  ) then
    return null;
  end if;

  insert into public.chat_reminder_log (user_id, unread_count)
  values (p_user_id, p_unread_count)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.claim_chat_reminder(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_chat_reminder(uuid, integer, integer) to service_role;

-- One todo list for the /admin page and the daily minor-fix routine.
-- Run by hand in the Supabase dashboard (SQL editor), BEFORE deploying the
-- code that reads these columns.
--
-- Status meaning:
--   todo       the admin's own item; the routine ignores it
--   planned    queued for the routine (it picks the latest priority_at first,
--              then the oldest created_at)
--   suggested  an idea added by the routine, waiting for the admin to approve
--   done       finished (the routine fills pr_url)
--   skipped    the routine did not do it (the reason is in note)
--
-- The old `done` column is kept but no longer used: `status` is the source of
-- truth. `done_at` is still set when a row becomes done.

begin;

alter table public.admin_todos
  add column if not exists status text not null default 'todo',
  add column if not exists where_hint text,
  add column if not exists added_by text not null default 'owner',
  add column if not exists pr_url text,
  add column if not exists note text,
  add column if not exists priority_at timestamptz;

-- Backfill from the old checkbox. Only touches rows that still have the
-- default status, so re-running this script never overwrites later changes.
update public.admin_todos
set status = 'done'
where done = true and status = 'todo';

alter table public.admin_todos drop constraint if exists admin_todos_status_check;
alter table public.admin_todos
  add constraint admin_todos_status_check
  check (status in ('todo', 'planned', 'suggested', 'done', 'skipped'));

alter table public.admin_todos drop constraint if exists admin_todos_added_by_check;
alter table public.admin_todos
  add constraint admin_todos_added_by_check
  check (added_by in ('owner', 'claude'));

alter table public.admin_todos drop constraint if exists admin_todos_where_hint_check;
alter table public.admin_todos
  add constraint admin_todos_where_hint_check
  check (where_hint is null or char_length(where_hint) <= 300);

-- RLS is unchanged: the admin-only policy from 20261129_admin_todos.sql still
-- applies to the new columns.

commit;

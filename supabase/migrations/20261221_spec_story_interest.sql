-- /specs ("합격자 스펙") demand test: a logged-in user marks interest in a
-- teacher's detailed admission story. Run by hand in the Supabase dashboard.
-- Check the result after 4 weeks with:
--   select count(*), count(distinct user_id) from spec_story_interest;

create table if not exists public.spec_story_interest (
  user_id uuid not null references auth.users(id) on delete cascade,
  teacher_id integer not null references public.teachers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, teacher_id)
);

alter table public.spec_story_interest enable row level security;

drop policy if exists "spec_story_interest_select_own" on public.spec_story_interest;
create policy "spec_story_interest_select_own" on public.spec_story_interest
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "spec_story_interest_insert_own" on public.spec_story_interest;
create policy "spec_story_interest_insert_own" on public.spec_story_interest
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "spec_story_interest_delete_own" on public.spec_story_interest;
create policy "spec_story_interest_delete_own" on public.spec_story_interest
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "spec_story_interest_select_admin" on public.spec_story_interest;
create policy "spec_story_interest_select_admin" on public.spec_story_interest
  for select to authenticated using (public.is_admin());

-- No anon access.
revoke all on public.spec_story_interest from anon;
grant select, insert, delete on public.spec_story_interest to authenticated;

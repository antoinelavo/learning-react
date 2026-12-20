-- /specs ("합격자 스펙") v2: anonymous admission records mined from teacher
-- profiles, plus a demand-test interest table. Run by hand in the Supabase
-- dashboard. Replaces the unreleased spec_story_interest design.
--
-- Check the result after 4 weeks with:
--   select count(*), count(distinct user_id) from spec_record_interest;
--
-- Opt-out for a teacher (terms Art. 7, clause 5):
--   update spec_records set is_hidden = true where teacher_id = <id>;

create table if not exists public.spec_records (
  id uuid primary key default gen_random_uuid(),
  teacher_id integer not null references public.teachers(id) on delete cascade,
  university text not null,
  major text,
  admission_year text,
  result text not null check (result in ('accepted', 'rejected', 'enrolled')),
  curriculum text,
  ib_total integer check (ib_total between 24 and 45),
  ib_subjects text,
  sat_total integer check (sat_total between 400 and 1600),
  sat_math integer check (sat_math between 200 and 800),
  sat_rv integer check (sat_rv between 200 and 800),
  detail text,
  is_hidden boolean not null default false,
  nudged_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists spec_records_teacher_idx on public.spec_records (teacher_id);

-- Server-only base table: RLS on, no policies, no grants.
alter table public.spec_records enable row level security;
revoke all on public.spec_records from anon, authenticated;

-- Public read goes through this view. It never exposes teacher_id, is_hidden
-- or nudged_at, and only lists records of approved, non-test teachers.
create or replace view public.spec_records_public as
  select r.id, r.university, r.major, r.admission_year, r.result, r.curriculum,
         r.ib_total, r.ib_subjects, r.sat_total, r.sat_math, r.sat_rv, r.detail
  from public.spec_records r
  join public.teachers t on t.id = r.teacher_id
  where r.is_hidden = false
    and t.status = 'approved'
    and coalesce(t.is_test, false) = false;

grant select on public.spec_records_public to anon, authenticated;

create table if not exists public.spec_record_interest (
  user_id uuid not null references auth.users(id) on delete cascade,
  record_id uuid not null references public.spec_records(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, record_id)
);

alter table public.spec_record_interest enable row level security;

drop policy if exists "spec_record_interest_select_own" on public.spec_record_interest;
create policy "spec_record_interest_select_own" on public.spec_record_interest
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "spec_record_interest_insert_own" on public.spec_record_interest;
create policy "spec_record_interest_insert_own" on public.spec_record_interest
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "spec_record_interest_delete_own" on public.spec_record_interest;
create policy "spec_record_interest_delete_own" on public.spec_record_interest
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "spec_record_interest_select_admin" on public.spec_record_interest;
create policy "spec_record_interest_select_admin" on public.spec_record_interest
  for select to authenticated using (public.is_admin());

revoke all on public.spec_record_interest from anon;
grant select, insert, delete on public.spec_record_interest to authenticated;

-- Atomically claims a teacher's weekly nudge slot (the throttle lives on the
-- teacher's first record). Returns true if the caller may send the email.
create or replace function public.claim_spec_nudge(p_teacher_id integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.spec_records
    where teacher_id = p_teacher_id order by id limit 1;
  if v_id is null then
    return false;
  end if;
  update public.spec_records set nudged_at = now()
    where id = v_id and (nudged_at is null or nudged_at < now() - interval '7 days');
  return found;
end;
$$;

revoke all on function public.claim_spec_nudge(integer) from public, anon, authenticated;
grant execute on function public.claim_spec_nudge(integer) to service_role;

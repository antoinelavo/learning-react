-- Shared admin to-do list shown on /admin.
-- Run by hand in the Supabase dashboard (SQL editor).

begin;

create table if not exists public.admin_todos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  done boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  done_at timestamptz
);

alter table public.admin_todos enable row level security;

-- Admins only: no anon access, no access for regular users.
revoke all on public.admin_todos from anon;
grant select, insert, update, delete on public.admin_todos to authenticated;

drop policy if exists admin_todos_admin_all on public.admin_todos;
create policy admin_todos_admin_all on public.admin_todos
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

commit;

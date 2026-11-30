# Spec: Admin to-do list

## Goal
A shared to-do list on the admin dashboard so all admins can track tasks in one place.

## Included
- New "To-do list" card on `/admin`, placed above `DashboardCards` (new component `app/admin/components/TodoList.jsx`).
- Quick add: text input, Enter or "Add" button adds a task.
- Toggle done/not done with a checkbox. Done tasks stay in the list, struck through.
- Edit a task title inline; delete a single task. Edit and delete are small, minimal outline icon buttons (Heroicons) with aria-labels, not text buttons.
- Filter tabs (shared `Tabs` kit): All / Active / Done, with the active count shown.
- "Clear completed" button removes all done tasks (with a confirm).
- Animations: new tasks slide and fade in; completing animates the check and draws the strike-through, then the task glides below the active ones; deleted tasks fade, slide and collapse. All CSS-only, honoring `prefers-reduced-motion`.
- Empty states for each filter; loading and error states.
- New table `admin_todos` via a new migration file in `supabase/migrations/` (written, never run).

## Not included
- Priority, due dates, notes, assignees, drag reorder.
- Showing who created or completed a task (`created_by` is stored but not displayed).
- Notifications, email, per-admin private lists, realtime sync (a reload or re-fetch after each action is enough).
- Any page other than `/admin`; no sitemap or SEO changes.

## Rules
- Table `admin_todos`: `id uuid pk default gen_random_uuid()`, `title text not null` (1-200 chars, trimmed), `done boolean not null default false`, `created_by uuid references auth.users(id) default auth.uid()`, `created_at timestamptz default now()`, `done_at timestamptz` (set when marked done, cleared when un-done).
- RLS on. One policy `for all to authenticated using (public.is_admin()) with check (public.is_admin())`, matching the existing pattern in `20261011_security_rls.sql`. No anon access.
- The component reads and writes through the shared anon client in `lib/supabase.js`; RLS is the real protection. No service-role key, no new API routes.
- Sort: active tasks first (newest on top), done tasks after (most recently done first).
- Use the shared UI kit (`Button`, `Input`, `Tabs`, `cardClasses`, `Notice`). Real buttons for actions, no arrow glyphs. The to-do list interface is in English (owner request, overrides the Korean-site-text default); code and comments are English.
- Mobile: single column, tap targets at least 40px, no horizontal scroll.
- A failed write shows an error `Notice` and leaves the list unchanged (no silent failures).
- Ask-before-changing area touched: database. The migration file is added to the repo only. It must be run by hand in the Supabase dashboard; the build does not run it.
- Does not touch payments, blog posts, or legal pages.

## Done when
- [x] `supabase/migrations/<date>_admin_todos.sql` creates the table, enables RLS, and adds the `is_admin()` policy.
- [x] `/admin` shows the To-do list card above the dashboard cards for admins; non-admins still get redirected as before.
- [x] Adding a task (Enter or button) shows it at the top; empty or over-200-char titles are rejected with a message.
- [x] Checking a task strikes it through, moves it below active tasks, and sets `done_at`; unchecking reverses it.
- [x] A task title can be edited inline and a task can be deleted.
- [x] The All/Active/Done tabs filter correctly and show counts; each has an empty state.
- [x] "Clear completed" removes only done tasks after confirmation.
- [x] A failed write shows an error and does not change the list.
- [x] Adding, completing and deleting a task each play an animation (verified with Playwright against a mocked API); reduced motion disables them.
- [ ] Layout works at phone width with no horizontal scroll. (not verified: needs the live table and an admin login)
- [x] `npm run build` passes.

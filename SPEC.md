# Spec: One todo list for the admin and the daily routine

## Goal
Merge the admin's personal todo list and the daily routine's `todo.md` into one list stored in Supabase. The owner edits it on `/admin`; the daily routine picks one queued item, fixes it, and opens a PR.

## Included
- **Migration** `supabase/migrations/20261220_admin_todos_routine.sql` (run by hand in the Supabase dashboard, before merging the code). Extends `admin_todos`:
  - `status text not null default 'todo'`, check in (`todo`, `planned`, `suggested`, `done`, `skipped`).
  - `where_hint text` (page or file, max 300 chars), `added_by text not null default 'owner'` (check in `owner`, `claude`), `pr_url text`, `note text`, `priority_at timestamptz`.
  - Backfill: `done = true` rows become `done`, the rest `todo`. The old `done` column stays but is no longer used (`status` is the source of truth); `done_at` is still set when a row becomes `done`.
  - Idempotent (`if not exists`, drop-then-create for constraints). The existing admin-only RLS policy is unchanged.
- **Admin list** (rewrite of `app/admin/components/TodoList.jsx`, same look as today):
  - Add box: title plus optional "where". Adds to 내 할 일.
  - Tabs with counts: 내 할 일 · Claude 대기 · 제안 · 완료.
  - Row actions per tab:
    - 내 할 일: checkbox (marks `done`), edit, delete, "Claude에게 맡기기" (→ `planned`).
    - Claude 대기: "맨 위로" (sets `priority_at = now()`), "되돌리기" (→ `todo`), edit, delete.
    - 제안: "승인" (→ `planned`), "삭제".
    - 완료: shows done and skipped rows with a chip, the PR link, and the skip reason (`note`); "되돌리기" moves a row back to Claude 대기 when it has a PR link or was skipped, otherwise to 내 할 일; delete.
  - Section title on `/admin` stays "할 일".
- **Routine** (`content/todo/routine-prompt.md`, rewritten): reads and updates `admin_todos` through the Supabase connector instead of `content/todo/todo.md`.
- Remove `content/todo/todo.md`. Update the routine line in `CLAUDE.md`.

## Not included
- Auto-merge, or Claude working on `todo`/`suggested` rows.
- Drag-to-reorder, due dates, assignees, comments.
- New API routes or env vars. The page keeps using the anon client and RLS.
- Changing the schedule (daily 16:00 KST) or the scheduled task's prompt.

## Rules
- **Ask-before-changing:** this adds a migration. It is written but never run by Claude; the owner runs it by hand first. Deploying the new UI before the migration makes the list fail to load.
- Routine, each run:
  1. Stop if 3 or more open PRs start with `todo/`.
  2. Pick the `planned` row with the latest `priority_at` (null last), then the oldest `created_at`. Skip it if an open PR already targets it.
  3. If it touches an "Ask before changing" area from `CLAUDE.md` (payments, migrations/schema/RLS, blog posts, legal pages, footer business info), set `status = 'skipped'` and `note` to the reason, and take the next `planned` row.
  4. Make the minimal change, run `npm run build` with placeholder env; if it can't pass, undo and mark the row `skipped` with the reason.
  5. Open one PR on `todo/<slug>`, then set the row to `done`, `done_at = now()` and `pr_url` to the PR link.
  6. Insert up to 2 `suggested` rows (`added_by = 'claude'`) from scanning the code, never duplicating any existing title of any status, and none if 5 or more `suggested` rows already exist.
  7. With no `planned` rows, only insert suggestions. No PR is opened.
- The routine only reads and writes the `admin_todos` table, with plain SELECT, INSERT and UPDATE statements. It never runs DDL, never deletes rows, and never touches another table.
- Ordering inside tabs: 내 할 일 newest first; Claude 대기 in pick order; 제안 and 완료 newest first.
- Site text in Korean, code and comments in English. Use `components/ui` (`Tabs`, `Input`, `Button`, `Badge`, `Notice`) and keep the existing animations, with reduced-motion respected.
- Every load or save failure shows a message; a failed save leaves the row where it was.
- Works at 375px with no horizontal scroll.

## Done when
- [ ] The migration file exists, is idempotent, adds all columns and constraints above, and backfills `status` from `done`.
- [ ] The four tabs show the right rows with counts, and every action above sends the right update (verified in a browser with mocked Supabase responses, checking the request payloads).
- [ ] The add box creates a `todo` row with the optional "where".
- [ ] "맨 위로" sets `priority_at`, and the Claude 대기 tab lists that row first.
- [ ] A failed save shows an error and leaves the row unchanged.
- [ ] `content/todo/routine-prompt.md` covers every routine rule above and no longer mentions `todo.md`; `content/todo/todo.md` is deleted.
- [ ] `CLAUDE.md` describes the database-backed list.
- [ ] No horizontal scroll at 375px (screenshot).
- [ ] `npm run build` passes.

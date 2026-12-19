# Spec: Daily minor-fix routine

## Goal
A scheduled Claude routine that takes one small item from a todo table each day, makes the change, and opens a PR for human review. Claude also adds suggestions to the table; the owner decides which ones become work.

## Included
- `content/todo/todo.md`: single table, the only source of work. Columns: `status | item | where | added by | PR | note`.
  - Statuses: `planned` (owner approved, Claude may work on it), `suggested` (Claude's idea, waits for the owner), `done`, `skipped`.
  - Starts with a short header explaining the statuses and 2-3 example `planned` rows the owner can replace.
- `content/todo/routine-prompt.md`: the instructions the scheduled run follows, in the same shape as `content/seo/routine-prompt.md` (setup, pick, change, build, suggest, PR).
- A line for this routine in the "Routines" list in `CLAUDE.md`.
- Scheduled task: daily at 16:00 KST (07:00 UTC, cron `0 7 * * *`), created after this PR is merged, running the prompt file.

## Not included
- Auto-merging. The owner reviews and merges every PR.
- Working on `suggested` rows, or picking its own work.
- Anything larger than a minor fix (new features, new pages, schema changes).
- Notifications beyond the PR itself.

## Rules
- Each run:
  1. Count open routine PRs (branch prefix `todo/`). If 3 or more, stop, open nothing, report "3 open routine PRs".
  2. Take the first `planned` row. Before starting, skip it if an open PR already targets it.
  3. If the row touches an "Ask before changing" area in `CLAUDE.md` (payments, `supabase/migrations/`, schema or RLS, `content/blog/`, legal pages, footer business info), set it to `skipped` with a reason in `note`, and take the next `planned` row.
  4. Make the minimal change, following `CLAUDE.md` (Korean site text, English code and comments, `components/ui` kit, `@/` imports, no secrets).
  5. Run `npm run build` with placeholder env values; fix failures. If it can't pass, don't open a code PR: mark the row `skipped` with the reason.
  6. Set the row to `done` and fill in the PR link.
  7. Add up to 2 `suggested` rows from scanning the code (for example UI not matching `components/ui`, Korean typos, dead code, stale docs). Never add a duplicate of an existing row of any status.
  8. Open one PR on branch `todo/<short-slug>` including the code change and the table edit. Title starts with `todo:`. Never merge it.
- If there are no `planned` rows: only add suggestions and open a PR with just the table change. If there are no new suggestions either, open nothing.
- One item per run.
- Never push to `main`. Never edit files under `content/blog/`.
- No database or payment changes of any kind, so no migration files.

## Done when
- [x] `content/todo/todo.md` exists with the header, statuses and example rows.
- [x] `content/todo/routine-prompt.md` exists and covers every rule above.
- [x] `CLAUDE.md` lists the routine with its schedule and prompt file.
- [x] `npm run build` passes.

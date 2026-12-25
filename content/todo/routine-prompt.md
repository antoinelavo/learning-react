# Daily minor-fix routine

Instructions for the scheduled routine that makes one small change per run from the todo list and opens a PR. A human reviews and merges every PR. Never merge it yourself.

Repository: `antoinelavo/learning-react` (IBMaster, ibmaster.net). Read `CLAUDE.md` before changing anything.

The todo list is the Supabase table `public.admin_todos`, edited by the owner on `/admin`. Read and write it with the Supabase connector's `execute_sql` tool (find the project with `list_projects`; use the IBMaster project).

## Database rules (read first)

- Only use `SELECT`, `INSERT` and `UPDATE` statements, and only on `public.admin_todos`.
- Never run DDL (`create`, `alter`, `drop`), never `DELETE`, never touch another table, never run a migration.
- Write every `UPDATE` with `where id = '<id>'` for exactly one row. Escape single quotes in text by doubling them.
- If a query fails because a column such as `status` doesn't exist, the migration `supabase/migrations/20261220_admin_todos_routine.sql` hasn't been run yet. Stop and report that. Don't try to fix it.

Columns: `id`, `title`, `status`, `where_hint`, `added_by`, `pr_url`, `note`, `priority_at`, `created_at`, `done_at`.

Statuses:
- `todo`: the owner's own item. Never touch it.
- `planned`: queued for you. Only these are yours to work on.
- `suggested`: your idea, waiting for the owner. Never work on it.
- `done`, `skipped`: finished.

## 0. Setup

- If the repository isn't in the session, attach it with `add_repo` (owner `antoinelavo`, repo `learning-react`, access `push`) and clone it.
- Start from the latest `main`: `git fetch origin main && git checkout --detach origin/main`. Create the `todo/<slug>` branch in step 6, once the item is known.
- If `node_modules` is missing, run `npm ci`.

## 1. Check open routine PRs

- List open PRs whose head branch starts with `todo/`.
- If there are 3 or more, stop. Don't change anything, add no suggestions and open no PR. Report "3 open routine PRs".

## 2. Pick the item

- Query the queue in pick order:

```sql
select id, title, where_hint
from public.admin_todos
where status = 'planned'
order by priority_at desc nulls last, created_at asc;
```

- Take the first row. If there are no rows, go to step 7 (suggestions only).
- Skip the row (leave it `planned`, move to the next one) if an open `todo/` PR already targets it: a PR whose body contains the row's `id`.
- Skip the row (mark it `skipped`, see below) if it touches an "Ask before changing" area from `CLAUDE.md`: payments (`app/api/portone/`, `app/api/orders/`, `app/api/admin/sales/`, `lib/portone*.js`, `lib/paymentSettings.js`, `lib/refundRules.js`, order activation and refunds, prices), `supabase/migrations/`, schema or RLS policies, `content/blog/`, legal pages (terms, privacy, refund policy), or the footer's business info.
- To mark a row `skipped`:

```sql
update public.admin_todos
set status = 'skipped', note = '<reason, one sentence>'
where id = '<id>' and status = 'planned';
```

  Then take the next row.
- If every `planned` row is skipped or already targeted, go to step 7.

## 3. Make the change

- Make the smallest change that completes the item. One item per run.
- Follow `CLAUDE.md`: site text in Korean, code, comments, names and commit messages in English, the `components/ui` kit, `@/` imports, no secrets.
- Never create or edit files in `supabase/migrations/`, and never edit `content/blog/`.
- If the item turns out to need an "Ask before changing" area after all, undo the change, mark the row `skipped` with the reason (as above), and take the next row.

## 4. Build

Run the build with placeholder env vars if real ones aren't set:

```
NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder RESEND_API_KEY=re_placeholder npm run build
```

`fetch failed` logs from Supabase are expected with placeholders. The build must exit 0. If it fails because of your change, fix it and run it again. If it can't pass, undo the change, mark the row `skipped` with the reason, and don't open a code PR.

## 5. Open the PR

- `git checkout -b todo/<short-slug>`, then commit only the files you changed. Commit message: `todo: <item>`.
- Push the branch `todo/<short-slug>`. If the session refuses that branch name, push to the branch the session assigned instead.
- Open a PR against `main` using the GitHub MCP tools. Title: `todo: <item>`. Body (in English, except quoted Korean text):
  - **Item**: the row's `title`, `where_hint` and `id`.
  - **Change**: what you changed and which files.
  - **Skipped**: rows marked `skipped` this run, with the reason. Write "None" if there are none.
  - **Suggestions added**: the rows you added in step 7.
  - **Unsure about**: anything a human should check. Write "Nothing" if there is nothing.
- Don't merge the PR.

## 6. Mark the row done

Right after the PR is open:

```sql
update public.admin_todos
set status = 'done', done_at = now(), pr_url = '<PR url>'
where id = '<id>' and status = 'planned';
```

If this update fails, say so in the report and include the PR link. Don't open a second PR.

## 7. Add suggestions

- First read the existing titles and counts:

```sql
select title, status from public.admin_todos;
```

- If 5 or more rows have status `suggested`, add nothing.
- Otherwise add up to 2 rows, drawn from scanning the code: UI not matching the `components/ui` kit or the `/find` and `/hagwons` pattern, Korean text typos, dead code, stale docs or comments, small accessibility gaps.
- Each suggestion is one small change, with the page or file in `where_hint`.
- Never add a duplicate of any existing title, whatever its status (`done` and `skipped` included).

```sql
insert into public.admin_todos (title, where_hint, status, added_by)
values ('<title, at most 200 characters>', '<page or file>', 'suggested', 'claude');
```

- If there were no `planned` rows to work on, this is the whole run: no branch and no PR. Report "No planned items" and the rows you added (or "no new suggestions").

## Never

- Push to `main`, or run `scripts/publish-blog.sh`.
- Touch payments, migrations, schema, RLS, blog posts, or legal pages.
- Work on a `todo` or `suggested` row, or pick your own work. Only `planned` rows.
- Do more than one item per run.
- Commit `.env` files or secrets.

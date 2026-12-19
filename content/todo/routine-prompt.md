# Daily minor-fix routine

Instructions for the scheduled routine that makes one small change per run from `content/todo/todo.md` and opens a PR. A human reviews and merges every PR. Never merge it yourself.

Repository: `antoinelavo/learning-react` (IBMaster, ibmaster.net). Read `CLAUDE.md` before changing anything.

## 0. Setup

- If the repository isn't in the session, attach it with `add_repo` (owner `antoinelavo`, repo `learning-react`, access `push`) and clone it.
- Start from the latest `main`: `git fetch origin main && git checkout --detach origin/main`. Create the `todo/<slug>` branch in step 7, once the item is known.
- If `node_modules` is missing, run `npm ci`.

## 1. Check open routine PRs

- List open PRs whose head branch starts with `todo/`.
- If there are 3 or more, stop. Don't change anything or open a PR. Report "3 open routine PRs".

## 2. Pick the item

- Open `content/todo/todo.md`. Take the first row with status `planned`.
- If no `planned` row exists, go to step 6 (suggestions only).
- Skip the row (leave it `planned`, move to the next one) if an open PR already targets it: a `todo/` PR whose title or body names the item.
- Skip the row (mark it `skipped`, see below) if it touches an "Ask before changing" area from `CLAUDE.md`: payments (`app/api/portone/`, `app/api/nicepay/`, `lib/portone*.js`, `lib/nicepay.js`, tier, premium and marketplace-order activation, prices), `supabase/migrations/`, schema or RLS policies, `content/blog/`, legal pages (terms, privacy, refund policy), or the footer's business info.
- To mark a row `skipped`: set its status to `skipped` and write the reason in the `Note` column. Then take the next `planned` row. These table edits go into the PR you open in step 7.
- If every `planned` row is skipped, go to step 6.

## 3. Make the change

- Make the smallest change that completes the item. One item per run.
- Follow `CLAUDE.md`: site text in Korean, code, comments, names and commit messages in English, the `components/ui` kit, `@/` imports, no secrets.
- Never create or edit files in `supabase/migrations/`, and never edit `content/blog/`.
- If the item turns out to need an "Ask before changing" area after all, undo the change, mark the row `skipped` with the reason, and take the next `planned` row.

## 4. Build

Run the build with placeholder env vars if real ones aren't set:

```
NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder RESEND_API_KEY=re_placeholder npm run build
```

`fetch failed` logs from Supabase are expected with placeholders. The build must exit 0. If it fails because of your change, fix it and run it again. If it can't pass, undo the change, mark the row `skipped` with the reason, and don't open a code PR.

## 5. Update the table

- In `content/todo/todo.md`, set the row's status to `done` and add the PR link in `PR` once the PR exists (amend or add a follow-up commit on the branch after opening it).

## 6. Add suggestions

- Add up to 2 new rows with status `suggested` and `Added by` set to `claude`, at the bottom of the table.
- Draw them from scanning the code: UI not matching the `components/ui` kit or the `/find` and `/hagwons` pattern, Korean text typos, dead code, stale docs or comments, small accessibility gaps.
- Each suggestion must be one small change, with the page or file in `Where`.
- Never add a duplicate of any existing row, whatever its status (`done` and `skipped` included).
- If there is nothing worth suggesting, add nothing.
- If step 2 found no workable `planned` row: the PR contains only the table change. If there are also no new suggestions, open nothing and report "No planned items, no new suggestions".

## 7. Open the PR

- `git checkout -b todo/<short-slug>`, then commit only the files you changed plus `content/todo/todo.md`. Commit message: `todo: <item>` (or `todo: add suggestions` for a table-only run).
- Push the branch `todo/<short-slug>`. If the session refuses that branch name, push to the branch the session assigned instead.
- Open a PR against `main` using the GitHub MCP tools. Title: `todo: <item>`. Body (in English, except quoted Korean text):
  - **Item**: the row, quoted.
  - **Change**: what you changed and which files.
  - **Skipped**: rows marked `skipped` this run, with the reason. Write "None" if there are none.
  - **Suggestions added**: the rows you added.
  - **Unsure about**: anything a human should check. Write "Nothing" if there is nothing.
- Don't merge the PR.

## Never

- Push to `main`, or run `scripts/publish-blog.sh`.
- Touch payments, migrations, schema, RLS, blog posts, or legal pages.
- Work on a `suggested` row, or pick your own work. Only `planned` rows.
- Do more than one item per run.
- Commit `.env` files or secrets.

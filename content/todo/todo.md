# Todo

The daily routine (`content/todo/routine-prompt.md`) takes the first `planned` row, from top to bottom, and fixes it in one PR.

Statuses:
- `planned`: approved and waiting. Reorder rows to change priority.
- `suggested`: proposed by Claude. Change it to `planned` to approve it, or delete the row.
- `done`: finished. The PR column links the change.
- `skipped`: Claude did not do it. The note says why (for example it touches payments, migrations/RLS, blog posts or legal pages, or the build could not pass).

Keep items small: one change, a few files. Put the page or file in `where` so Claude starts in the right place.

| Status | Item | Where | Added by | PR | Note |
|---|---|---|---|---|---|
| planned | Replace the create-next-app boilerplate with a short project README (what IBMaster is, how to run it, pointer to CLAUDE.md). Example row: replace or delete it. | `README.md` | owner | | |
| planned | Remove the duplicate PostCSS config (the two files are identical; keep one). Example row: replace or delete it. | `postcss.config.js`, `postcss.config.mjs` | owner | | |

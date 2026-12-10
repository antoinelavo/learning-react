# Spec: Chat email recovery for teachers

## Goal
Make sure teachers can receive chat emails: fix missing teacher emails and unlinked accounts, then send a one-time reminder to teachers who have unread chat messages.

## Included
- **Step 1, data fix (one-time, data only):**
  - Fill blank `teachers.email` for linked teachers from their login email (`users.email`). Fill blank `teachers.email` for unlinked teachers from the first email found in `contact_information`.
  - Link unlinked teachers to an existing account by setting `teachers.user_id`, only for exact matches (see Rules). About 13 candidates today, 4 of which are already linked elsewhere.
  - Before any write, show the lists in chat: links (teacher name, matched account, role), email backfill counts, and everything skipped with the reason. Write only after the owner approves.
- **Step 2, admin reminder tool:**
  - `app/api/admin/chat-reminders/route.js`: admin-only `POST { mode: 'preview' | 'send' }`.
  - `app/admin/chat-reminders/page.jsx`, linked from `/admin`: loads the preview list (teacher name, login email, unread count, latest unread time), then a "보내기" button sends. Shows per-teacher sent/failed after sending.
  - `lib/email/chatReminderTemplate.js`: reminder email in the style of `chatMessageTemplate.js`.
- **Send log (added after the first build):**
  - `supabase/migrations/20261210_chat_reminder_log.sql`: table `chat_reminder_log` (user, status `claimed`/`sent`/`failed`, unread count, time) and RPC `claim_chat_reminder`. Server-only (RLS on, no policies). The owner runs it by hand in the Supabase dashboard.
  - The preview shows, per teacher, when a reminder was last sent. A teacher reminded in the last 14 days is excluded and listed as "이미 발송됨" with the date.
- **Email text (Korean):**
  - Subject: `[IBMaster] 읽지 않은 채팅 메시지가 {n}개 있습니다`
  - Body: `{teacherName} 선생님, 안녕하세요. 학생이 보낸 채팅 메시지 {n}개를 아직 읽지 않으셨습니다. 채팅 알림 메일이 제대로 전달되지 않았을 수 있어 안내드립니다.` Button: `메시지 확인하기` (links to `https://www.ibmaster.net/?chat=<most recent unread conversation id>`).

## Not included
- Finding out why emails failed (Resend logs) or changing `app/api/chat/notify-message`.
- Linking teachers beyond exact contact-email matches. The 16 teachers with no email anywhere get nothing.
- Scheduling, or reminders to students.
- A way to clear or edit the log from the UI. The owner edits it in the Supabase dashboard if needed.
- Changes to the chat opt-out toggle or to `/apply`, and any schema, migration or RLS change other than the send-log migration listed under Included.

## Rules
- **Recipients:** teachers with `status = 'approved'`, a linked account, `is_test` not true, and `chat_email_notifications` not false, who have at least one message with `read_at` null created in the last 14 days, and who received no message (read or unread) in the last 24 hours. One email per teacher.
- **Address:** send to `users.email` (the address chat emails already use). A teacher with no usable login email is shown in the preview as skipped.
- **Server decides:** `send` recomputes the recipient list on the server and never trusts a list from the browser. Auth is `getAdminFromRequest`; the page uses `authFetch` and checks `role === 'admin'` like other admin pages.
- **Sending:** use `sendTeacherEmail` from `lib/email/teacherEmail.js`, one at a time. A failed send does not stop the rest. Escape HTML in the teacher name in the template. After a send the button is disabled for that page session.
- **Send log:** before each email the server reserves the teacher with `claim_chat_reminder` (atomic, so two simultaneous sends cannot both get it). If the reservation is refused or errors, that teacher is not emailed. The row is then set to `sent` or `failed`. `claimed` and `sent` rows block another reminder for 14 days; `failed` rows do not. If the log table cannot be read, preview and send both stop and send nothing (a missing table gets a message pointing at the migration). A `claimed` row that never became `sent` or `failed` (a send cut off mid-way) keeps blocking and shows as "발송 확인 필요"; the owner checks Resend and sets that row to `failed` in the dashboard to allow a retry.
- **Step 1 matching:** `teachers.email` is filled only where blank; existing values are never changed. A link is made only when the contact email matches exactly one `users.email` (case-insensitive), that user has `role = 'teacher'`, and that user is not already linked to another teacher row. Setting `user_id` gives that account control of the profile, so non-matching or ambiguous rows are listed for the owner and left alone.
- **How step 1 is applied:** I run the updates through the Supabase connector after the owner approves the lists, with no migration file. If the `protect_teacher_columns` trigger blocks an update, stop and tell the owner instead of working around it.
- **Ask before changing areas touched:** live database rows (step 1, data only, as above) and one new migration for the send log, requested by the owner; it is written but not run by me. Not touched: payments, existing migrations, existing RLS, blog, legal pages.
- Site text is Korean; code, comments and commit messages are English.

## Done when
- [x] The lists were shown in chat and approved before any write; the number of rows changed matches the approved lists. (7 links, 137 + 24 emails filled = 130 + 31)
- [x] No teacher with a blank `teachers.email` still has a login email or a contact email that could have filled it, and no non-blank value changed. (16 blanks left, all unlinked with no email)
- [ ] No user is linked to more than one teacher row (a duplicate-check query returns 0 rows), and each linked teacher's `user_id` is the approved account. (The 7 approved links are correct and each account has one teacher row. The check still returns 2 accounts with 3 and 2 teacher rows that were already there: teacher ids 458-460 and 472-473.)
- [x] A request to the API route without an admin token returns 401; a non-admin visiting `/admin/chat-reminders` is redirected.
- [ ] The preview list matches a direct SQL query for the same recipient rule (14 teachers before the 24-hour exclusion). (Not run live: needs an admin session. SQL expects 13 recipients today; the rules are checked with a scratch test.)
- [ ] Sending emails each previewed teacher once, shows per-teacher sent/failed, and skips opted-out, test and no-email teachers. (Not run live: needs an admin session and Resend. Skip rules are covered by the scratch test.)
- [x] The email uses the Korean text above and escapes the teacher name.
- [x] The migration creates `chat_reminder_log` and `claim_chat_reminder`; a second claim for the same teacher inside 14 days returns null, and `failed` rows do not block. (Checked on a throwaway local Postgres, not the live DB: 6 simultaneous claims gave exactly one id.)
- [ ] After the owner runs the migration, the preview shows each teacher's last reminder date, and a teacher already reminded appears under "이미 발송됨" instead of in the send list.
- [ ] Without the migration, preview and send return `reminder_log_unavailable` and send nothing. (Loader logic checked with a stubbed DB; the live route was not called, it needs an admin session.)
- [x] `npm run build` passes.

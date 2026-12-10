# Spec: Ongoing chat reminders for teachers

## Goal
Let the admin keep reminding teachers who have unread chat messages, without emailing the same teacher twice about the same messages. A teacher who was reminded is marked as such, and is reminded again only when something new has arrived.
Already done earlier: teacher emails backfilled, 7 teachers linked to their accounts, and a first batch of about 13 reminders sent before any log existed.

## Included
- **Page `/admin/chat-reminders` (exists, extended):** one list of every approved teacher with unread messages from the last 14 days.
  - Rows that will be emailed show an "이전 발송" column (date, or "없음") and a "재알림" badge if they were reminded before.
  - Excluded rows show the reason: "이미 발송됨 (새 메시지 없음)", "발송 후 24시간 이내", "최근 24시간 내 메시지", "알림 끔", "이메일 없음", "테스트 계정", "승인 안 됨".
  - A "최근 발송 기록" section lists the last 20 reminders (teacher, date, unread count, status).
  - The send button emails only the rows that will be emailed; the server recomputes them.
- **Send log:** `supabase/migrations/20261210_chat_reminder_log.sql` (never run yet, so edited in place): table `chat_reminder_log` and RPC `claim_chat_reminder`, with a 24-hour window instead of 14 days. The owner runs it by hand in the Supabase dashboard.
- **Backfill of the teachers already emailed:** from the owner's Resend export (13 reminder emails, 2026-12-10 20:22 KST). After the migration has run, I insert one row per teacher through the Supabase connector: 11 delivered ones as `sent`, the 2 that Resend suppressed (이채원, Olivia) as `failed`, each at its Resend send time. The owner approved this list.
- **Email text:** the sentence about notification mails not arriving is replaced with `학생이 답변을 기다리고 있을 수 있으니 확인해 주세요.` Subject and the rest stay as they are.

## Not included
- Automatic or scheduled sending. The admin clicks the button (the repo has no cron jobs).
- Per-teacher send buttons, or editing the recipient list in the UI.
- Editing or clearing the log from the UI. The owner uses the Supabase dashboard if needed.
- Showing the indication anywhere except `/admin/chat-reminders`.
- Reminders to students, and changes to `notify-message`, the opt-out toggle or `/apply`.

## Rules
- **Who is emailed:** an approved, non-test teacher with a linked account, a usable login email and `chat_email_notifications` not false, who has at least one unread message from the last 14 days, received no message at all in the last 24 hours, and either was never reminded, or was last reminded at least 24 hours ago and has an unread message that arrived after that reminder.
- **Last reminder:** the latest log row with status `sent` or `claimed`. `failed` rows are ignored. A `claimed` row (a send cut off before its result was saved) counts as a reminder, is shown as "기록 미완료", and stops mattering by itself once a newer unread message arrives.
- **Email count:** the number in the email is the teacher's total unread messages from the last 14 days, as now.
- **No double sends:** before each email the server reserves the teacher with `claim_chat_reminder` (atomic; refuses if a `claimed` or `sent` row exists in the last 24 hours). If the reservation is refused or errors, that teacher is not emailed. Then the row is set to `sent` or `failed`.
- **Log unreadable:** preview and send stop and send nothing; a missing table gets a message pointing at the migration.
- **Backfill rows:** `status` `sent` (delivered) or `failed` (suppressed by Resend), `created_at` = the Resend send time, `unread_count` = the number in the email subject. Teachers are matched by login email.
- **Ask before changing areas touched:** the unrun migration (edited, not run by me) and one data insert into the new table (backfill, after approval). Not touched: payments, other migrations, RLS on existing tables, blog, legal pages.
- Site text is Korean; code, comments and commit messages are English.

## Done when
- [x] The page lists every approved teacher with unread messages, each with "이전 발송" (date or 없음); repeat sends carry a "재알림" badge. (Checked in a browser with mocked API data.)
- [x] A scratch test of the rules passes for: never reminded; reminded with no newer unread message (excluded); reminded 24+ hours ago with a newer unread message (included); reminded under 24 hours ago (excluded); a `failed` row (ignored); a `claimed` row (counts as a reminder).
- [x] The revised migration passes on a throwaway local Postgres (not the live DB): a second claim within 24 hours returns null, a claim after 24 hours returns an id, a `failed` row does not block, and 6 simultaneous claims give exactly one id.
- [x] The email contains the new sentence and no longer contains the old one; the teacher name is still escaped.
- [x] The "최근 발송 기록" section shows the last 20 log rows. (Query limit 20; checked in a browser with mocked data.)
- [ ] After the owner runs the migration and approves the list: the already-emailed teachers are in the log, and none of them is in the send list unless they have an unread message that arrived after the send time.
- [x] `npm run build` passes.

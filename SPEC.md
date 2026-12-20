# Spec: 합격자 스펙 v2 (anonymous admission records) and terms update

Replaces the first version of `/specs` (teacher cards with name, photo and profile link) before it launches. PR #127 is reworked, not merged as is.

## Goal
Phase 0 demand test for a future paid "detailed admissions story" marketplace. `/specs` shows anonymous admission records (university, major, year, result, IB/SAT scores) mined from teacher profiles, centered on the university and score, like Clastify's applicant list. Logged-in users can say they want more details; that interest is recorded and the teacher is nudged to complete their profile.

## Included
- **Mining (owner-reviewed, not automatic):**
  - `scripts/mine-spec-records.mjs` (read-only, re-runnable) reads approved, non-test teacher text (`school`, `shortintroduction`, `longintroduction`, `experience`) and writes a review sheet (CSV in the scratchpad, not committed): one proposed record per university or score found, with the source bio line beside it.
  - The owner approves or fixes rows. Only approved rows are loaded into the new table, by SQL the owner reviews and runs by hand.
  - Re-mining later repeats the same steps.
- **New table `spec_records`** (migration, run by hand by the owner):
  - Columns: `id uuid pk`, `teacher_id integer` (references `teachers(id)`, on delete cascade), `university text`, `major text null`, `admission_year text null` (for example `2024/2025`), `result text` (`accepted` | `rejected` | `enrolled`), `curriculum text null` (`IB` | `SAT` | `AP` | `A-level` | other), `ib_total int null` (24 to 45), `ib_subjects text null`, `sat_total int null` (400 to 1600), `sat_math int null`, `sat_rv int null`, `detail text null` (verbatim excerpt of the teacher's own bio sentence about this admission), `is_hidden boolean default false`, `created_at timestamptz default now()`.
  - RLS on with no policies: base table is server-only (admin client). Public read goes through the view below.
- **View `spec_records_public`:** all columns except `teacher_id` and `is_hidden`; only rows with `is_hidden = false` whose teacher is `approved` and `is_test = false`. Granted to `anon` and `authenticated`.
- **Page `/specs`** ("합격자 스펙"), ISR (`revalidate = 3600`), reading `spec_records_public`:
  - **Card (one admission per card):** the university name as the largest text, the result badge (합격 / 불합격 / 진학), the scores (IB total, SAT total) as the second most prominent element, then major, year and curriculum chips. The `detail` excerpt is expandable. A "basics" row holds the common fields; the detail slot holds the excerpt.
  - **No** teacher name, photo, school-as-identity, profile link, teacher id or any other teacher identifier in the HTML, props, JSON-LD or GA events.
  - **Search and filters:** university and major text search; university groups (SKY, KAIST/POSTECH, 성균관·한양대, 의약학 계열, overseas); SAT total range; IB total range; admission year; result; curriculum; IB subject. Filtering is client-side (the dataset is small). Empty fields never match a range filter.
  - Intro text on the page: the records are organized from information teachers published on their profiles.
  - Metadata, canonical `/specs`, openGraph, and `ItemList` JSON-LD listing only the records (no teacher URLs).
- **One button** per card, "자세한 합격 스토리 알림 받기", no price:
  - Logged out: go to login, then return to `/specs`.
  - Logged in: insert a row in `spec_record_interest` (user + record), then show "신청 완료" and a line "자세한 이야기가 준비되면 이메일로 알려드릴게요"; can be undone. Anon browser client plus RLS (users insert, select and delete only their own rows; admins read all).
  - **Teacher nudge:** after a new interest row, a server route emails the teacher (to `users.email` via `teachers.user_id`) that students are interested in their admission record and asks them to complete their profile (link to their dashboard). It never reveals who clicked. At most one such email per teacher per 7 days; it must never block or fail the click.
- **New table `spec_record_interest`:** `user_id uuid` (references `auth.users`), `record_id uuid` (references `spec_records`), `created_at`; primary key (`user_id`, `record_id`).
- **Opt-out:** `update spec_records set is_hidden = true where teacher_id = <id>` (run by the owner on request); the public view then drops those records. `data/specs-excluded.js` is removed because the page no longer sees teacher ids.
- **GA events:** `spec_interest_click` (record id only), `spec_filter_used` (filter name).
- **Navigation and sitemap:** keep the existing nav link and `/specs` entry.
- **Terms update** (`app/terms/page.js`): reword clause 4 so it no longer says nothing new is collected, and describe the page as records organized from profile information. Clauses 1 and 5 and the dated 부칙 line stay. No announcement.
- **Remove** the first version's teacher-card UI, the teacher link, the profile pictures and `spec_story_interest` (migration replaced before it is ever run).

## Not included
- Payments, prices, checkout, payouts, seller upload, or a marketplace.
- A teacher-facing form to enter or edit records (the nudge sends them to the existing profile editor). A later spec can add it.
- Teacher verification or document upload.
- Opening a chat with the teacher, or any way for a user to contact a teacher or learn who they are.
- Email to the interested student, and any announcement of the terms change.
- Privacy policy changes.
- Automatic publishing of mined rows without the owner's review.

## Rules
- Site text Korean; code and names English. UI kit and shell `max-w-3xl mx-auto px-4 py-4`; real buttons; phone width works.
- **Teacher identity never leaves the server.** Not in HTML, JSON, JSON-LD, GA, URLs or the view.
- Keep `status = 'approved'` and `is_test = false`; never expose email, contact info, bank fields or student ID.
- `detail` is a verbatim, trimmed excerpt, not a rewrite. Scores are only loaded after the owner approves the row.
- No payment code touched. **Ask-before-changing areas touched:**
  - Database: two tables, one view and policies in one new migration, run by hand by the owner (the old `20261221_spec_story_interest.sql` is replaced). The build must not run it.
  - Legal page: `app/terms/page.js`, as the owner asked. Note: Article 3 promises notice of amendments, so a silent change may be hard to enforce.
- The page, the migration and the terms change ship together.
- **Success bar (4 weeks after launch):** at least 50 rows in `spec_record_interest` from at least 25 distinct users (`select count(*), count(distinct user_id) from spec_record_interest`). If not met, keep the page for SEO only and do not build the paid marketplace.

## Done when
- [ ] `supabase/migrations/` has the new migration with `spec_records`, `spec_record_interest`, the `spec_records_public` view and the RLS policies, and the old `20261221_spec_story_interest.sql` is gone (not run by the build).
- [ ] A review sheet of mined records exists, each row with its source bio line, and the owner has approved rows before any load SQL is produced.
- [ ] `/specs` shows one card per record with the university and scores as the most prominent text, result and chips, and an expandable detail excerpt.
- [ ] No teacher name, photo, link, id or school-as-identity appears anywhere on the page, in its props, JSON-LD or GA events (checked by searching the rendered HTML).
- [ ] The filters work: text search, university group, SAT range, IB range, year, result, curriculum, IB subject; empty values never match a range.
- [ ] The single button works logged out (login, return) and logged in (record, confirmation, undo); no price is shown.
- [ ] After a new interest row the teacher nudge email route runs at most once per teacher per 7 days, never names the student, and never blocks the click.
- [ ] The page states that records are organized from teacher-published profile information.
- [ ] `app/terms/page.js` has the reworded clause 4, clauses 1 and 5, and the dated 부칙 line.
- [ ] `npm run build` passes.

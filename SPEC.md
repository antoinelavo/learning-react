# Spec: 합격자 스펙 page (free summaries) and terms update

## Goal
Phase 0 demand test for a future paid "detailed admissions story" marketplace. Publish a free page, `/specs` (합격자 스펙), that summarizes admissions details teachers already wrote on their public profiles, and record which teachers' detailed stories logged-in users want. Update the terms so the company may display and use that profile information and so the page is described as a summary of existing profile data.

## Included
- **Page `/specs`** (title "합격자 스펙"), server-rendered, ISR like `/find` (`revalidate = 3600`), listing summary cards:
  - Source: approved, non-test teachers only (`status = 'approved'`, `is_test = false`), read with `TEACHER_PUBLIC_COLUMNS` (never `select('*')`).
  - Inclusion rule: the teacher's `school`, `shortintroduction`, `longintroduction` or `experience` text mentions an IB score, an SAT score, a Korean university or a medical-type school (서울대, 연세대, 고려대, KAIST, POSTECH, 성균관, 한양대, 의대, 약대, 치대 and similar). Rule and keyword lists live in a pure helper `lib/specs.js` (no Supabase or Node imports).
  - Manual opt-out: a list of teacher ids in `data/specs-excluded.js`; listed teachers never appear. Handled by the owner on request.
  - Card shows: profile picture, name, school, short intro, a trimmed excerpt of the existing text that contains the admissions details (cut by length only, never rewritten or paraphrased), and a link to the teacher's profile (`teacherProfilePath`). No contact info, email, rate or bank fields.
  - Filters: university group chips (for example SKY, KAIST/POSTECH, 성균관·한양대, 의약학 계열) matched by keywords in the school and text, using `Chip`/`Tabs` from the UI kit.
  - Intro text on the page: this page is a summary of information already published on teacher profiles.
- **Interest button** on each card, "자세한 합격 스토리 알림 받기", no price shown:
  - Logged out: send the visitor to log in, then return to `/specs`.
  - Logged in: insert a row in the new table; the button then shows an "신청 완료" state and can be undone.
  - Use the anon browser client with the user's session (no new API route); access is enforced by RLS.
- **New table** `spec_story_interest` via a new migration file, `supabase/migrations/20261221_spec_story_interest.sql` (the owner runs it by hand in the Supabase dashboard):
  - Columns: `user_id uuid` (references `auth.users`), `teacher_id integer` (references `teachers(id)`), `created_at timestamptz default now()`; primary key (`user_id`, `teacher_id`).
  - RLS on. Policies: a user can insert, select and delete only their own rows (`auth.uid() = user_id`); admins can select all (`is_admin()`). No public read.
- **Google Analytics events** (GA is already loaded in `app/layout.js`): `spec_page_view` via the normal page view, `spec_interest_click` (with teacher id), `spec_filter_used`.
- **Navigation:** a "합격자 스펙" item in the desktop nav (`components/DesktopNav.client.jsx`) and the mobile menu (`components/MobileMenuToggle.client.jsx`), and `/specs` added to `scripts/generate-sitemap.js` with `public/sitemap.xml` regenerated.
- **SEO:** metadata (title, description, canonical `/specs`, openGraph) and an `ItemList` JSON-LD like `/find`.
- **Terms update** in `app/terms/page.js` (draft Korean wording below), with no announcement.

## Not included
- Any payment, checkout, price display, payout, seller upload, listing creation or marketplace code.
- Teacher verification (school email, document upload).
- New structured teacher fields (IB score, SAT, major, activities) or changes to the apply or dashboard forms.
- One page per teacher for specs (only the list page), or filters by score.
- A teacher opt-out toggle (opt-out is manual).
- Emails or notifications to interested users or to featured teachers, and any announcement of the terms change (the owner chose to update without announcing it).
- Changes to the privacy policy.
- Reusing the old `resources`, `purchases` or `payouts` tables.

## Rules
- Site text is Korean; code, comments and names are English. Use the UI kit (`Button`, `cardClasses`, `Chip`, `Badge`, `Notice`) and the shell `max-w-3xl mx-auto px-4 py-4`; real buttons for actions, no arrow glyphs; works at phone width.
- Query only public columns; keep `is_test = false` and `status = 'approved'`; never expose email, contact information, bank fields or student ID number. Excerpts come from the teacher's existing text, truncated, not rewritten.
- Exclude every id in `data/specs-excluded.js`.
- No payments touched. **Ask-before-changing areas touched:**
  - Database: one new migration file only, run by the owner by hand; the build must not run it.
  - Legal page: `app/terms/page.js`, edited as the owner asked (no announcement; a dated line in 부칙 keeps the document consistent). Note for the owner: Article 3 says amendments are announced with their content and date, so a silent change may be hard to enforce if a teacher disputes it.
- **Terms wording (draft):**
  - Article 7, clause 1 replaced with: "1. 이용자가 사이트에 제출하거나 등록한 모든 정보(예: 선생님 프로필에 기재한 학교, 학과, 점수, 소개, 경력, 과목, 사진 등)는 회사가 사이트 및 회사가 운영하는 서비스에서 게시, 표시, 요약, 정리하여 이용할 수 있습니다."
  - New Article 7, clause 4: "4. 회사는 선생님 프로필에 기재된 정보를 선생님 목록, 검색 결과, '합격자 스펙' 페이지 등 사이트 내 여러 화면에서 형식을 바꾸어 표시할 수 있습니다. '합격자 스펙' 페이지는 선생님 프로필에 이미 공개된 정보를 요약하여 보여주는 페이지이며, 프로필에 없는 정보를 새로 수집하거나 공개하지 않습니다."
  - New Article 7, clause 5: "5. 선생님 회원이 요청하는 경우 회사는 해당 선생님의 정보를 '합격자 스펙' 페이지에서 지체 없이 제외합니다."
  - 부칙 gets a second line: "개정된 본 약관은 YYYY년 M월 D일부터 시행합니다." where the date is the build date.
- The page and the terms change ship together in one PR.
- **Success bar (measured after 4 weeks):** at least 50 `spec_story_interest` rows from at least 25 distinct users (`select count(*), count(distinct user_id) from spec_story_interest`). If not met, keep the page for SEO only and do not build the paid marketplace.

## Done when
- [ ] `/specs` renders a list of summary cards for approved, non-test teachers that match the inclusion rule, with no email, contact, rate or bank data, and none of the ids in `data/specs-excluded.js`.
- [ ] University filter chips narrow the list and the choice is reflected in the GA event.
- [ ] Each card links to the teacher's profile and has the interest button; logged-out clicks go to login and back, logged-in clicks create or remove a row, and no price is shown.
- [ ] `supabase/migrations/20261221_spec_story_interest.sql` exists with the table, primary key and RLS policies described above (not run by the build).
- [ ] The page states that it summarizes information already on teacher profiles.
- [ ] The nav (desktop and mobile) links to `/specs`, and `public/sitemap.xml` includes `/specs`.
- [ ] Metadata, canonical and `ItemList` JSON-LD are present for `/specs`.
- [ ] `app/terms/page.js` contains the amended Article 7 (clauses 1, 4, 5) and the dated 부칙 line.
- [ ] `npm run build` passes.

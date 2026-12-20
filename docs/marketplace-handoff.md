# IB Master: marketplace handoff (written 2026-12-07)

Handoff for a new session that will build (1) a document marketplace and (2) the "applicant profile" (합격 스토리) marketplace for IB Master (ibmaster.net). Everything here comes from a long strategy conversation: codebase reading, live Supabase queries (read-only aggregates), Google Search Console and Analytics exports, revenue numbers from the owner, and web research. Treat the numbers as a 2026-12-07 snapshot and re-query before relying on them.

**Updated 2026-12-20: the plan is now phased.** Phase 0 (free summary pages built from existing teacher profile data, section 3b) needs no payments and can start now. The paid marketplace (sections 4–6) starts only after the card-payment blocker below clears **and** Phase 0 shows demand.

## 0. Blocker and rules

- **Blocker:** the owner is waiting for the payment provider **KG Inicis** to approve the Plus and Premium card payments. The marketplace work starts only after card payments are verified working.
  - The repo code uses **Toss Payments** (`lib/toss.js`, `app/api/toss/*`). The `payments` table also has `portone` and `bank_transfer` providers, and NicePay is legacy. Confirm with the owner which provider and flow will actually take card payments before writing any checkout code.
  - Evidence of a card problem: since Sep 26, 9 consecutive Toss card checkouts stayed `pending` with no payment key. Every paid payment since Oct came via bank transfer. This may simply be the pending approval.
- **Repo rules (CLAUDE.md):** work on a branch and open a PR, never push to `main`. Ask before changing payment code, anything in `supabase/migrations/` (migrations are run by hand in the Supabase dashboard), blog posts, or legal pages (terms, privacy, refund policy, footer business info). Site text is Korean; code, comments, commit messages are English. Use the shared UI kit in `components/ui` and the page shell `max-w-3xl mx-auto px-4 py-4`. Never `select('*')` on tables with column grants. `npm run build` is the only check (no tests, no lint).
- **Owner preferences:** concise answers, brutally honest feedback.

## 1. Business context

- IBMaster: Korean site for finding IB/SAT tutors and hagwons, with blog, chat, and paid teacher listings. Solo founder, run as a side project, paid out of pocket. Brand promise: **free, zero commission, contact via KakaoTalk/email off-site**. Only cost: a Claude subscription.
- **Goal:** ₩1,000,000 per month. Realistic checkpoint agreed in conversation: ₩300k/month by about March 2027.
- **Revenue today:**
  - Real monthly revenue (owner's figures, KRW): 2025-07 67,500 / 08 117,500 / 09 122,500 / 10 67,500 / 11 22,000 / 12 10,000 / 2026-01 18,000 / 02 21,000 / 03 9,000 / 04 56,000 / 05 102,000 / 06 104,340 / 07 50,000 / 08 50,000 / 09 21,000 / 10 89,000 / 11 189,000 / 12 18,000 (Dec 1–2 only).
  - Lifetime about ₩1.13M over 18 months (average about ₩63k/month, best ₩189k). Flat for 18 months while signups grew from about 15 to about 80 a month.
  - Supabase revenue tables are not fully accurate (the owner says so); the owner's numbers win. Sep–Dec totals match closely (about ₩308k vs ₩317k).
- **Products:**
  - **Plus (플러스)**: ₩9,000, **one time**, unlimited contact reveals. Framed as a 12-month term that renews free, but nothing in `teachers.tier` expires. About ₩99k paid since launch (late Sep), about 32% of revenue since September and about 9% of lifetime. Hard-coded amount in `lib/tierActivation.js`, `components/TierUpgradeOffer.js` and `app/api/toss/*` checks.
  - **Premium listing**: ₩5,000 per subject per month (₩12,000 for 3 subjects), 5 spots per subject (`components/PremiumListingOffer.js`, `lib/premiumActivation.js`). About ₩209k since Sep across 10 purchases, 7 distinct teachers, 3 repeat buyers. This is the only repeating revenue.
  - Hagwons: 1–2 hagwons paid ₩50k/month for ads but did not sustain. Some hagwons don't want even a free service; some inquire about paid placement. The two highest-paying premium accounts are hagwon teachers listed as teachers.
- **Free tier:** 2 contact reveals per rolling 30 days, enforced only in the `reveal_student_job` RPC. Reveal system launched around Sep 24, 2026 (`20260924_teacher_tier_system.sql`), so older requests could never be revealed.

## 2. Data snapshot (read-only queries, about 2026-12-07)

**Users and supply**
- 1,189 users: 587 teacher-role, 378 student-role, 221 no role, 2 hagwon, 1 admin. 252 teacher-role users never finished a teacher profile.
- 372 approved teachers (362 free, about 10–11 Plus), 8 rejected, 9 pending. Most teachers say they found the site via Google search (204+ of about 372); only about 9 cite the blog.
- Teacher rate median about ₩50k/hour (`rate` stored in 만원).
- Subjects: heavy oversupply in Math AA, Chemistry, Biology, Physics, EE, TOK (8–20 teachers per request). Tightest is English (Lang&Lit SL/HL, Literature, B), still 2.6–4.3 teachers per request. No teachers at all for Music HL, Spanish ab initio, Sports Science, Latin (1 request each). No real subject gap.

**Demand and matching**
- 170 student requests total. About 20–25 per month (Aug 22, Sep 22, Oct 20, Nov 25, Dec 9 in the first week). Requests carry no user account (email plus password hash). 118 of 170 are IB DP students (IB 1학년/2학년); 145 of 170 are online.
- Since Sep, 85–92% of new requests are revealed within 7 days; average 4.6 reveals in the first week; views per request up about 50% versus summer. About 60 teachers a month view requests (24–36 in summer).
- 11 Plus teachers made 154 of 285 total reveals (54%). 81 teachers have ever revealed; 14% of them (11) bought Plus. **10 free teachers are at the reveal cap now; 14 more are one reveal from it.**
- Chat: 41 conversations, 105 messages. Teacher replies: 40% overall, 1 of 7 in the last week. `found_teacher_through_platform`: 14 yes, 25 no, 131 blank.
- Hagwon requests fell from 6–12/month in spring to 1–3/month; 52 total; 2 hagwon accounts.

**Conversion estimates (rough; GA has no conversion events)**
- Visitors to signup about 5–6%; visitors to a request about 2% (inflated by teacher traffic); request to reveal within 7 days 85–92%; approved teachers to Plus 3%; revealers to Plus 14%.
- Payment attempts since Sep: 11 paid of 30 (37%), after excluding 10 PortOne test-looking rows from Oct 10. Toss card: 3 of 13. Bank transfer: 8 of 17. Premium listings: 9 of 26 started requests paid.

**Traffic**
- Search Console, last 3 months to Nov 26: about 2,313 clicks, 39.6k impressions, CTR 5.8%, average position about 9; flat at 20–30 clicks/day. Impressions fell about 40% around Nov 13; the owner changed nothing. Most likely harmless (loss of deep-ranking English impressions), unverified. Compare Nov 13–26 with Oct 30–Nov 12 on the Pages tab to confirm.
- South Korea 64% of clicks; Singapore, Indonesia, Japan, Vietnam are likely Korean expat families. Desktop 56%, mobile 41%.
- Top pages: `/` (582 clicks, mostly brand), `/blog/korean-IB-schools` (401), `/find` (153), `/blog/universities-that-accept-IB` (142), `/sat-hagwons` (116), `/hagwons` (103). About 100 teacher profile pages get 0–16 clicks each.
- Brand searches ("ib master" and variants) are about 10% of clicks; direct is about 25% of sessions. Non-brand Google still brings new people.
- Low-CTR opportunities: `/blog/3-year-admission-program` (4,153 impressions, 1.28% CTR), `/blog/SAT-scores-by-university` (3,112, 2.31%), `/blog/IB-scores` (1,696, 2.18%).
- Demand signals relevant here: queries like "3년 특례 합격자 스펙", "3년 특례 의대 스펙", "sat 1560". Top traffic is admissions information (Korean IB schools, which universities accept IB, SAT scores by university, 3-year 특례).
- Google Analytics, Nov 2–Dec 1 vs Oct 3–Nov 1: 1,336 active users (+5.9%), 2,635 sessions (+16.9%), organic search 1,690 sessions (+34%), direct 663, referral 72 (-66%). 90% of users are new; week-1 return about 4%, then about 2%. Revenue shows ₩0 and no key events exist. Organic sessions (1,690) far exceed Google clicks (about 770/month), so Naver/Daum/Bing probably contribute.
- Blog to marketplace: `blog_posts.find_page_clicks` is tiny (best post 6 total). The blog is not feeding requests.
- Repo history: about 180 commits in Oct–Nov went to the community board (8 posts, 1 comment, 0 likes), dashboard, IB calculator, exam calendar and four scheduled routines (weekly SEO blog, weekly SEO audit, monthly security audit, weekly marketplace report). Revenue stayed flat.
- Other: the SEO audit of 2026-11-26 reported production deploys failing since Nov 19 (teacher named `.`); PR #87 fixed it. Verify the production deploy is healthy.

## 3. Decisions and views reached in the conversation

1. **Over-engineering is real.** Freeze new features unrelated to revenue; judge progress on money, not shipped features.
2. **Hagwons:** keep the hagwon **directory** pages (SEO traffic, what hagwons actually pay for; sell placement). Merge or retire the hagwon **request** system and hagwon accounts (2 accounts, 1–3 requests/month). Treat hagwon teachers as another provider type on the teacher marketplace. One student request form with a 과외 / 학원 / 상관없음 choice. Respond to hagwons who ask about paid placement and take bank transfer; that needs no code.
3. **Not a teacher shortage.** The bottleneck is student demand plus teacher replies to students.
4. **Limited-time Plus sale for teachers at the cap:** run it by hand first (personal message plus bank transfer), not in code. Do not repeat monthly.
5. **Plus is not the engine.** At ₩9,000 one time it cannot reach ₩1M. A realistic stack (illustrative): monthly teacher plan, premium listings, hagwon placements, marketplace. Without new products the business plausibly tops out around ₩150–250k/month.
6. **Cheapest wins before the marketplace:** test card checkout, message the capped teachers, close stale requests, close stale hagwon requests, approve the pending teacher applications.

## 3b. Phase 0: free summaries first (demand test, no payments needed)

**Decision (2026-12-20):** before building any paid marketplace, publish free applicant-profile summaries from information teachers already put on their profiles, and measure demand. It costs little, needs no payment provider, seeds the catalogue and SEO, and gives the founding-seller invitation list.

**Why the data supports it** (read-only text search over approved teachers' `shortintroduction`, `longintroduction`, `experience`; rough regex, re-run before relying on it; 381 approved, not test):
- about 69 mention an IB score, about 28 mention an SAT score
- about 135 mention a Korean university (서울대, 연세대, 고려대, KAIST, 성균관, POSTECH and similar), about 68 mention a medical-type school (의대, 약대, 치대 and similar)
- 306 have long bios (over 500 characters)

**Competitor check:** Clastify's applicants page (https://www.clastify.com/applicants) is free to join, labeled "Verified Profiles. Proven Results.", and shows school, application year and accepted/rejected counts; profiles often have thin stats and activities. The page could not be opened directly from the session (network blocked), so this comes from search snippets. The owner targets Korean-university teachers and Korean admissions (IB, 특례), a different market.

**What to build (small):**
1. **Public, indexable summary pages**, generated from existing teacher data (school, major, scores, 3–5 lines), browsable by university, major and score. Keep them public so Google can index them; people already search "3년 특례 합격자 스펙", "3년 특례 의대 스펙", "sat 1560". Link each summary to the teacher's profile page (helps teachers get students). Never invent or rewrite a teacher's claims; show only what they wrote, trimmed. Keep `teachers.is_test = true` rows out. Use `lib/teacherColumns.js`, never `select('*')` on `teachers`.
2. **Gate only the "full story" action behind free signup**, not the summaries, so SEO is not lost and interest is measurable.
3. **A "full story coming / notify me" button**, optionally with a price shown, as a willingness-to-pay test (label it honestly as a launch notification).
4. **GA events** (none exist today): summary_viewed, full_story_clicked, signup_from_summary, notify_me_clicked. These can start with GA only, with no new table or migration. Any stored waitlist table needs a migration the owner runs by hand.
5. **Notify the teachers** being featured and offer an opt-out. Then invite them: "write the full story and get paid" (this is the founding-seller recruitment list, see section 4).

**Keep the free tier short** (the summary), so the paid version (full timeline, activities, what they would do differently, advice) still has value.

**Decision rule:** if within about 3–4 weeks the summaries bring meaningful signups and notify-me clicks (suggested bar: at least 50 notify-me clicks or 30 signups from summary pages, owner to confirm), proceed to the paid build in sections 4–6. If not, stop and keep the free pages for SEO only.

**Legal and consent:** featuring teachers' own public profile facts on summary pages is low risk, but tell them and offer opt-out; do not add personal documents or verification here. Any privacy-policy or terms change needs the owner's approval.

## 4. The marketplace idea (what to build)

**Concept:** a marketplace where verified teachers (mostly university students) sell documents to students and parents. Two document types in one generic listing system:
1. **Applicant profiles / 합격 스토리** (launch with this one; promote it first): a seller's own detailed admissions story: school, IB or SAT scores, extracurriculars, what they did and when, university and major (for example "SNU biomedical, IB 43"). Differentiator: much more detailed than free Naver cafe/Orbi posts, because sellers are paid instead of getting likes.
2. **Study resources** (second): study notes, guides and other documents.
   - Avoid selling IAs, EEs or past papers: academic-integrity and copyright risk.

Why applicant profiles first: matches the visitors (admissions information seekers and parents), needs about 30 minutes of writing per seller, no copyright issue, and verification makes the story credible. Free teaser posts can double as SEO and as a demand test.

**Core rules proposed**
- **Seller reward ("founding seller"):** 0% commission plus free Plus for the first N approved sellers (suggested N about 15) who verify their account and list at least one approved item. Reward is only given after your review, so spam listings don't earn it. Plus never expires, so "free" means forever.
  - Cost is small: about ₩30k/month of forgone Plus sales, and about 3% payment fee on each sale. The owner accepts this as a marketing fee.
  - Needs a cap and a review date so it doesn't become permanent by default.
  - Define the normal commission (suggested 20–30%) so "0%" is meaningful. The old schema used `platform_fee_krw`.
  - Wording: "as long as the marketplace exists", not "career".
- **Verification:** the owner wants teachers to upload official documents (student ID card, enrollment certificate, transcript) with the student ID number and similar details crossed out, for credibility with students and parents.
  - Korean precedent: Everytime accepts student ID, school webmail, enrollment certificate or portal ID. 김과외 (the owner's reference, "kimstudy") says it verifies members' identity and education itself and has strengthened the process through links with universities; a wiki page says identity verification became mandatory for all member types in June 2023 (low-reliability source). One community post claims 김과외 education verification wants documents with nothing blocked out, an unverified anecdote that suggests redacted uploads may not be accepted there. No evidence that 김과외 or Everytime shows the raw documents publicly; they appear to verify privately and show a result.
  - **Design to build (follows the 김과외 / Everytime pattern: verify privately, show only the result):**
    1. Two verification routes: school email (`.ac.kr` with a Resend code, no images stored) or document upload (student ID, enrollment certificate or transcript).
    2. Document uploads go to a **private** R2 bucket, are never publicly readable, and are only opened in an admin review queue.
    3. Accept the upload even if the seller has not redacted it, because 김과외 reportedly may not accept blocked-out documents (unverified anecdote). The admin sees the full document; nothing from it is ever shown publicly.
    4. After approval, delete the original (or keep it only for a stated retention period) and strip metadata from anything kept. Store only the result: verified flag, university, year, date, reviewer.
    5. Public display is a badge ("재학 인증 완료" plus university and year). No document image appears on the site.
    6. Verification is required for the badge and the founding-seller reward, not for creating a listing.
  - **Owner's wish for public, redacted documents (not the default design):** the owner believes visible documents add credibility. If kept, make it an optional extra: the seller uploads a redacted score report or transcript excerpt as part of their profile, an admin reviews it first, and it only appears with the badge. Risks the owner has been told about: redaction mistakes, easily faked images, sensitive data stored and shown. The owner decides; do not publish raw uploads.
  - `teachers.student_id_number` already exists as a private column; check what is collected now.
  - Privacy law: resident registration numbers cannot be processed even with consent; student IDs usually don't show them, transcripts and enrollment certificates may. Update the privacy policy (legal page, ask the owner first) and set a retention rule.
- **Pricing:** the owner proposed ₩50,000 per story (anchored on consulting at about ₩100k/hour). Research suggests this may be high for one story:
  - Kmong IB/AP international school 합격 사례집: 38 cases, 123 pages, ₩55k / ₩65k / ₩79k tiers.
  - Study-abroad consulting: about ₩60k/hour on Kmong, average about ₩70k/hour on Soomgo; ₩550k/hour for a grad-school consultant.
  - Advice given: test two price points (for example about ₩20k for a single story and ₩50k for a premium or bundled set) instead of guessing. Parents of IB and 특례 students may pay more for detailed, verified, school-specific stories.
- **Revenue math:** ₩1M/month of platform revenue at 20% commission means ₩5M of sales, which is 100 sales at ₩50k, about 7.7% of the roughly 1,300 monthly users. Not reachable at current traffic; the realistic aim is a few hundred thousand won a month at first.
- **Stop rule (agreed principle):** fewer than 10 paid sales (or under about ₩100k) within 30 days of launch means stop adding features.
- **Cold-start:** do not wait for hundreds of listings. 10–15 curated items are enough to avoid an empty marketplace. The upload tool is how the first items get collected. Seed by inviting about 10 verified teachers who are admitted to well-known universities, and write a few profiles directly with them.

## 5. Suggested build scope (a weekend; keep it small)

**Build:**
1. Seller side: create a listing (type, title, subject or school/major tags, price, description, file or profile text), saved as draft, then "submit for review". Seller dashboard with sales and earnings.
2. Admin review queue: approve or reject listings; approve or reject verification; mark founding sellers (reward flag).
3. Buyer side: browse and filter, listing detail with a free preview or teaser, checkout, "my purchases" with download.
4. Delivery: private R2 bucket plus short-lived signed URLs. **Watermark each PDF with the buyer's email** (for example with `pdf-lib`) to discourage sharing.
5. Payout: record a sale ledger; pay sellers **manually, monthly** by bank transfer after the tax steps below. Do not build automatic payouts yet. Toss offers a 정산지급대행 settlement service if automation is wanted later.
6. GA events: sign_up, request_posted, reveal, checkout_start, purchase (also listing_viewed, listing_submitted).

**Skip for now:** ratings and reviews, search, bundles, subscriptions, DRM, automatic payouts.

**Technical notes**
- **File uploads:** Vercel rejects function request bodies over 4.5MB with a 413, so upload PDFs directly to R2 with presigned URLs, not through a route. R2 is already used via `@aws-sdk/client-s3` (`app/api/upload-profile-picture`).
- **No server-side session:** API routes must receive the access token (`lib/authFetch.js`, `getUserFromRequest`, `getAdminFromRequest` in `lib/supabaseAdmin.js`). Admin pages check role on the client only; real protection is RLS (`is_admin()`) plus `getAdminFromRequest`.
- **Payments:** reuse the idempotent pattern (a success route plus a webhook calling one activation function that flips a `pending` payment to `paid` once). Keep that guard.
- **Existing empty tables (live DB, not on `main`):** `resources` (teacher_id, title, subject, resource_type, session_month/year, score, price_krw, file_key, file_size_bytes, status), `purchases` (order_id, resource_id, buyer_id, teacher_id, price_krw, platform_fee_krw, teacher_earning_krw, payment_key, status, payout_id), `payouts` (monthly per-teacher). All have **0 rows** and come from open PRs; the `resources` design is IB-subject-specific, so a generic listing table (with a `type` field) is probably better. Check the live schema with the Supabase connector (project `scdoramzssnimcbsojml`) and the open PRs first. `20261110_security_audit.sql` tightens policies on these tables and must be run by hand.
- **Migrations and RLS:** all new tables need RLS and go in new migration files the owner runs by hand. Use RPCs or column grants for private fields (delivery file keys must never be readable by non-buyers).
- Hide test teachers (`teachers.is_test`) in any new public teacher query.
- A teacher id is an integer in `teachers`, but `users.id` and `teachers.user_id` are uuid/text; mind the casts (see `20260910_fix_chat_teacher_id_cast.sql`).

## 6. Money, tax and legal checklist (before taking real money)

- Confirm with an accountant: business registration (Korean guidance says seller business registration is expected for continuous sales, whether or not 통신판매업 is filed), 통신판매중개업 filing for a marketplace, **3.3% withholding** on payouts to non-business sellers (typical for Korean talent marketplaces), year-end/quarterly transaction reporting platforms make to the tax authority, and VAT treatment of e-books/digital documents.
- Toss's docs say a platform distributing payments to sub-sellers must be registered as a PG or use a settlement agency service. Ask KG Inicis (or the final provider) whether marketplace-style payouts are allowed under the current merchant approval.
- Update terms, privacy policy and refund policy (legal pages: owner approval required). Digital-content refunds need a clear policy. Sellers must grant a license to sell the content and warrant that the content is their own and truthful. Consent for stories; no real names; scores self-reported unless verified.
- Fabrication risk: money gives sellers a reason to embellish. Verification plus an admin review and a report/takedown route mitigate this.

## 7. Risks and criticisms to keep in view

1. Demand is unproven. The earlier resources tables have 0 rows, the community board is nearly empty. The pattern to avoid is building instead of selling. Hold to the stop rule.
2. Free competition (Naver cafes, Orbi) and paid competition (Kmong PDF bundles at ₩55–79k for 38 cases).
3. Early sales earn the platform nothing with 0% commission; define what the marketplace earns afterwards.
4. Sharing of purchased PDFs (mitigate with watermarks).
5. Sensitive-document handling (privacy, breach liability, forged uploads). Unredacted private uploads are safer to verify but make storage security and a short retention period more important; never expose them publicly or through any client-readable path.
6. Traffic is about 1,300 users/month and informational; conversion to buyers may be low until traffic or trust grows.
7. The solo owner's time. Marketplace work must not displace selling work already agreed (hagwon outreach, capped-teacher sale, checkout test).

## 8. Order of work for the next session

**Phase 0 (start now, no payments needed):**
1. Write a short `SPEC.md` with `/spec` for the free summary pages (section 3b), get approval, build with `/build` in one PR.
2. Add the GA events (summary_viewed, full_story_clicked, signup_from_summary, notify_me_clicked).
3. Notify featured teachers, offer opt-out, and invite the best ones to write full stories.
4. Review the results after 3–4 weeks against the decision rule in section 3b.

**Phase 1 (only if Phase 0 shows demand and card payments work):**
5. Confirm card payments are approved and working (KG Inicis); confirm which provider the code should use.
6. Read the live schema (`resources`, `purchases`, `payouts`) and the open PRs; decide whether to reuse or replace.
7. Write `SPEC.md` using `/spec` (Goal, Included, Not included, Rules, Done when) from sections 4–6 and get the owner's approval.
8. Build the weekend scope with `/build`, one PR, migrations as new files for the owner to run by hand.
9. Launch with the founding sellers recruited in Phase 0; applicant profiles first; run the 30-day test with the stop rule.
10. Review conversion weekly (the weekly marketplace report routine exists in `content/marketplace/`).

## 9. Open questions for the owner

- Which provider will process cards (KG Inicis directly, via PortOne, Toss)? Are Plus and Premium both pending approval?
- Is the business registered? Is 통신판매중개업 filed? Who will do the 3.3% withholding and reporting?
- Final prices, commission rate, founding-seller cap N and the review date.
- Which parts of 김과외's verification does the owner want to copy? ("Kimstudy" in the conversation means 김과외; see section 4 for what research found.)
- Confirm the verification design in section 4: private unredacted upload plus badge only, or also the optional public redacted excerpt?
- Retention rule for private verification documents (delete after approval, or keep for how long).
- Phase 0: confirm the success bar (suggested: 50 notify-me clicks or 30 signups from summary pages in 3–4 weeks) and whether to show a price on the notify-me button.
- Phase 0: how should the summaries be created and kept current (generated automatically from profile text, or hand-edited, or teachers opt in and fill a short form)?

## 10. Research sources

- Clastify Earn (pays students for coursework uploads): https://www.clastify.com/upload/earn
- Clastify applicant profiles (free to join, outcome and essay focused; seen via search only): https://www.clastify.com/applicants
- Kmong IB/AP admissions casebook, ₩55k–79k: https://kmong.com/gig/471452
- Kmong 합격자소서 PDF bundles: https://kmong.com/gig/645507
- Kmong study-abroad consulting, about ₩60k/hour: https://kmong.com/gig/92064
- Soomgo study-abroad consulting prices: https://soomgo.com/prices/%EC%9C%A0%ED%95%99-%EC%BB%A8%EC%84%A4%ED%8C%85
- Everytime verification methods: https://www.segye.com/newsView/20230914504038 and https://seoulstart.com/ko/guides/korea-student-apps-guide
- 김과외 verification: https://apps.apple.com/kr/app/id1392809044 (also https://thewiki.kr/w/김과외 and the community post https://orbi.kr/00077328056, both low reliability)
- Kmong tax and settlement: https://kmong.com/support/expert-center/posts/708 and https://guide.taxmedicenter.com/talent-market-income/
- Toss 정산지급대행: https://www.tosspayments.com/blog/articles/30365
- Korean unique ID and resident number rules: https://www.easylaw.go.kr/CSA/template/hwp/csm/1257/2-3-2-7/parsed/content.view.html

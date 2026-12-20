# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

IBMaster (ibmaster.net): a Korean site for finding IB/SAT tutors and hagwons, with a blog, chat, and paid teacher listings.

## Stack

- Next.js 15, React 19, plain JavaScript (no TypeScript). Tailwind CSS 3.
- Both routers are in use. Most pages and all real API routes are in `app/`. The blog post page (`pages/blog/[slug].js`) and teacher profile page (`pages/profile/[name].js`) are still in `pages/`. `README.md` is unedited create-next-app boilerplate.
- `next.config.js` sets `pageExtensions: ['js', 'jsx']`, so only `.js`/`.jsx` files become routes (a `.ts` or `.mdx` page file is ignored). Every `.js` file under `pages/` is a route, so `pages/profile/ContactButton.js` is also served at `/profile/ContactButton`; put new shared components in `components/`.
- Both `postcss.config.js` and `postcss.config.mjs` exist with identical content; edit both or remove one.
- **Admin pages** (`app/admin/`) check `role === 'admin'` on the client only (via `useAuth`). Real protection comes from RLS (`is_admin()` policies) and from `getAdminFromRequest` in admin API routes, which the admin pages call through `authFetch` (`lib/authFetch.js`, sends the session as a Bearer token).
- Supabase for auth and database. The shared client is in `lib/supabase.js`. File storage is Cloudflare R2 via `@aws-sdk/client-s3` (`app/api/upload-profile-picture`), not Supabase storage. Vercel rejects function request bodies over 4.5MB with a 413 before the route runs, so shrink images in the browser first with `lib/resizeImage.js` (as `/apply` and `/dashboard` do).
- PortOne V2 for card payments (`lib/portone.js`, `lib/portoneClient.js`, `lib/portoneActivation.js`, routes in `app/api/portone/`). Toss was removed. NicePay is legacy and can be removed if it gets in the way.
- Resend for email (templates in `lib/email/`). Hosted on Vercel.
- Import paths use the `@/` alias for the repo root.
- UI uses the shared kit in `components/ui` (`Button`/`buttonClasses`, `chipClasses`, `Tabs`, `Input`/`Select`/`Textarea`, `cardClasses`, `Badge`, `Notice`). Match `/find` and `/hagwons`: real buttons for actions (no text links styled as actions, no arrow glyphs in labels), page shell `max-w-3xl mx-auto px-4 py-4`. On the community post page, back is a top-left `<` icon button (`components/community/BackButton.client.jsx`).

## Commands

- `npm run dev` starts the dev server on port 3000.
- `npm run build` is the only check: there are no tests (so no single-test command) and no ESLint config (`package.json` has a `lint` script, but with no config `next lint` only starts an interactive setup prompt, so don't use it as a check). The build needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `RESEND_API_KEY` (`lib/supabase.js` and the Resend client throw at import without them). Placeholder values are enough for a build check; Supabase `fetch failed` logs are then expected. Features at runtime also read `SUPABASE_SERVICE_ROLE_KEY`, `R2_*` / `NEXT_PUBLIC_R2_PUBLIC_URL` (uploads), `PORTONE_STORE_ID` / `PORTONE_CHANNEL_KEY` / `PORTONE_API_SECRET` (payments), `RESEND_FROM_EMAIL`, and `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_SITE_URL`.
- **Routines** (scheduled Claude Code runs that open PRs; each follows its prompt file, so read it before changing the area):
  - SEO blog, weekly: `content/seo/routine-prompt.md` (one post from `content/seo/keywords.md`, per `content/seo/guide.md`).
  - SEO audit, weekly (Thu): `content/seo/audit-routine-prompt.md`; reports in `content/seo/audits/`. Needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `PAGESPEED_API_KEY`.
  - Security audit, monthly (10th): `content/security/audit-routine-prompt.md`; read-only, proposed SQL goes in a new migration file and is never run by the routine.
  - Marketplace report, weekly (Mon): `content/marketplace/routine-prompt.md`; read-only counts only, reports in `content/marketplace/reports/`.
  - Daily minor fix (16:00 KST): `content/todo/routine-prompt.md`; one `planned` row per run from the `admin_todos` table (edited on `/admin`, the 할 일 list; statuses `todo`/`planned`/`suggested`/`done`/`skipped`), read and updated with the Supabase connector. PR on a `todo/` branch, stops at 3 open `todo/` PRs. It adds up to 2 `suggested` rows; only the owner promotes them to `planned`. Skips rows that touch the "Ask before changing" areas. Its columns come from `supabase/migrations/20261220_admin_todos_routine.sql`.
- `ANALYZE=true npm run build` opens the bundle analyzer.
- `node scripts/generate-sitemap.js` rebuilds `public/sitemap.xml`. It reads the Supabase URL and anon key from the environment or `.env.local`, and exits non-zero (without writing) if the teacher fetch fails.

## Architecture

- **Supabase clients.** Browser code and pages use the anon client in `lib/supabase.js` (`pages/profile/ContactButton.js` creates its own anon client). API routes that run without a user session (PortOne/NicePay, notify emails, dashboard stats, admin routes) use the service-role client from `getSupabaseAdmin()` in `lib/supabaseAdmin.js`, which needs `SUPABASE_SERVICE_ROLE_KEY`. Never import it from client code. Community routes use `supabaseAdmin` (the same client, as a lazy proxy) after verifying the caller via `lib/communityAuth.js`. `lib/premiumActivation.js` and `lib/tierActivation.js` take a `db` argument: server routes pass the admin client, the admin pages use the default (admin session + RLS).
- **RLS baseline** is `supabase/migrations/20261011_security_rls.sql`. Every table has RLS. Column grants hide `student_jobs`/`hagwon_requests` `email`, `kakao_contact`, `edit_password_hash` and `teachers` bank details, `student_id_number`, `email` from anon/authenticated, so `select('*')` on those tables fails for normal users: use `lib/teacherColumns.js` / `lib/requestColumns.js`. Private fields come from RPCs: `get_student_job_contact` (after `reveal_student_job`), `get_hagwon_request_contact` (hagwon accounts), `get_student_job_for_edit` and `update_*_with_password` (password edits), `get_my_teacher_profile`, `admin_list_teachers`. Triggers `protect_user_columns` / `protect_teacher_columns` stop users changing their own role, tier, reveal counters or approval status. If a write fails silently, check RLS first.
- **Live DB drift:** the live database also has `expedite_payments`, `payouts`, `purchases`, `resources` and `blog_posts`, which no migration on `main` defines (they come from open PRs; nothing on `main` uses them). `20261110_security_audit.sql` tightens their policies and must be run by hand. The live `payments` table also differs from `20260924_teacher_tier_system.sql`: it has `order_id`, `provider_payment_id` and `portone_payment_id` instead of `toss_order_id` / `toss_payment_key`, and the code uses the live names. Inspect the live schema with the Supabase connector, not only the migration files.
- **No server-side session.** There is no cookie or SSR auth helper and no `middleware.js`. `supabase.auth.getUser()` on the shared client inside an API route has no session, so it returns no user. A route that needs the user must receive the access token from the client and verify it: `lib/authFetch.js` + `getUserFromRequest`/`getAdminFromRequest` in `lib/supabaseAdmin.js`, or for community routes `communityAuthHeaders` (`lib/communityClient.js`) + `getCommunityUser`/`requireCommunityWriter`/`requireAdminUser` (`lib/communityAuth.js`).
- **Auth and chat state** live in React contexts (`contexts/AuthContext.jsx`, `contexts/ChatContext.jsx`), wired up in `components/Providers.client.jsx`. Chat data access is in `lib/chat/chatClient.js`.
- **Payments are idempotent by design.** The browser inserts a `pending` row (`payment_request` for premium listings, `payments` for the 플러스 tier; marketplace orders are created by `app/api/marketplace/orders`), opens the PortOne window with that order id as the paymentId, then lands on `app/api/portone/complete`. PortOne has one webhook URL per mode: `app/api/portone/webhook` handles all three products. Both paths call `lib/portoneActivation.js`, which re-fetches the payment from PortOne and then runs the same activation function (`lib/premiumActivation.js`, `lib/tierActivation.js`, `lib/marketplaceOrders.js`), each of which only flips a row from `pending` to `paid` once. Keep that guard if you touch these.
- **Teacher tiers and reveals:** teachers browse student requests (`student_jobs`) and "reveal" contact info. Free tier gets 2 reveals per rolling 30 days; 플러스 is unlimited. The limit is enforced only in the `reveal_student_job` RPC (latest version in `20261011_security_rls.sql`, which also checks the caller owns the teacher id); `lib/reveal.js` is a client wrapper and its remaining-count is display-only.
- **Request boards:** `/students` (`student_jobs`, views in `student_job_views`) is the board teachers reveal from; `/hagwon-requests` (`hagwon_requests`, `hagwon_request_views`) is the hagwon equivalent. Both query Supabase directly from client components.
- **Community board** (`/community`, Naver-cafe style): details in `docs/community.md` (read it before touching community code). Essentials: base `community_*` tables have no RLS policies, so all access goes through API routes with `supabaseAdmin` (public reads use the `community_posts_public` view); write routes use `requireCommunityWriter`, `withCommunityErrors` and `checkRateLimit` from `lib/communityAuth.js`; anonymous posts and comments must never expose `user_id`; drafts (`is_draft`) are only written by Claude when the owner asks. Launch steps are in `TODO.md`.
- **Blog** is MDX files in `content/blog/`, read from disk at build time by `pages/blog/[slug].js` (`getStaticPaths`/`getStaticProps`). The index is `app/blog/page.jsx`.
- **Marketplace** (`/marketplace`, `app/api/marketplace/`, spec in `SPEC.md`): all tables are server-only (RLS, no policies); the public pages read the `marketplace_listings_public` view. Selling is gated by `MARKETPLACE_SELLER_MODE` (default `test_only`: only `is_test` teachers; `all`: real teachers only). Payments use PortOne V2 (`lib/portone.js`). Private files live in the `R2_PRIVATE_BUCKET_NAME` bucket. Open items are in `docs/marketplace-todo.md`. `docs/marketplace-handoff.md` is a 2026-12-07 strategy snapshot written before the PortOne move: its `lib/toss.js` / `app/api/toss/*` references no longer exist.
- **Teacher profiles** are ISR (`revalidate: 60`, `fallback: 'blocking'`) from the Supabase teachers table.
- **Test teachers:** rows with `teachers.is_test = true` are excluded from `/find` (`app/find/TeacherList.jsx`) and from profile pages. Keep that filter on any new public teacher query.
- **Hagwon listings** are static data in `data/` (`hagwons.js`, `sat-hagwons.js`), not the database.
- **Hagwon fees** come from a committed NEIS snapshot, `data/hagwon-neis.json`, keyed by each listing's `neis.id`. Rebuild it with `NODE_USE_ENV_PROXY=1 node scripts/update-hagwon-neis.mjs` (needs `NEIS_API_KEY` in `.env.local`). Fees come from the hakwon.neis.go.kr search site because the official open API has none for 학원. Pages read the snapshot at build time only (`lib/hagwonNeis.js`).
- **No cron jobs.** `vercel.json` is empty. The daily digest was removed; new requests are emailed instantly.
- **Subscriber emails** (`notify-subscribers`): the browser calls it right after a student or hagwon request is posted, and it emails the matching newsletter list (`newsletter_subscriptions` / `hagwon_newsletter_subscriptions`). If `TEST_OVERRIDE_EMAIL` is set, every recipient is replaced with that address.
- **Teacher account emails** go to `users.email` via `teachers.user_id` and are sent from admin-only routes in `app/api/teachers/` (`notify-approved`, `notify-plus`, `notify-premium`). The admin pages call them through `authFetch` (`lib/upgradeEmail.js` for upgrades) only after the change itself succeeded; an email failure never undoes it.
- **Chat emails:** `sendMessage()` in `lib/chat/chatClient.js` fires `app/api/chat/notify-message` after inserting the row; that route must never block or fail a send (it returns `{ok:false}` instead of throwing). Emails link to `https://www.ibmaster.net/?chat=<conversation id>`, which `ChatContext` opens. The one-time unread reminder for teachers is admin-only: `app/api/admin/chat-reminders`, with pure rules in `lib/chatReminderRules.js` and data loading in `lib/chatReminders.js`.
- **Roles:** user role is `users.role`; teacher approval state is `teachers.status` (helpers `getUserRole`/`getTeacherStatus` in `lib/supabase.js`).
- **Onboarding:** OAuth sign-ups (Kakao/Google) get a `users` row with no `role` or `username` (`handle_new_user` trigger). `components/OnboardingGate.client.jsx`, mounted in `Providers`, shows a blocking modal on every page except the auth flow pages until both are set. It waits for `profileLoaded` from `AuthContext`, so a failed profile query doesn't trigger it.
- Component filenames ending in `.client.jsx` / `.server.jsx` mark client vs. server components.
- Features are planned in `SPEC.md` (written via `/spec`, implemented via `/build`). Both skills live in `.claude/skills/`; `.claude/launch.json` holds the dev-server launch config.
- `TODO.md` tracks planned work (community board launch checklist, unsubscribe flows).

## Rules

- Always work on a branch and open a pull request. Never push to `main`.
- Do not run `scripts/publish-blog.sh`. It pushes straight to `main`.
- Site text is Korean. Code, comments, names, and commit messages are English.
- Never commit `.env` files or secrets.

## Ask before changing

- Payment code: `app/api/portone/`, `app/api/nicepay/`, `lib/portone*.js`, `lib/nicepay.js`, tier, premium and marketplace-order activation, and prices. The 플러스 price (9000) is hard-coded in `lib/tierActivation.js` and `components/TierUpgradeOffer.js`; premium listing prices are in `components/PremiumListingOffer.js`.
- Database: anything in `supabase/migrations/`, schema, or RLS policies. New migrations are run by hand in the Supabase dashboard.
- Blog posts in `content/blog/`.
- Legal pages (terms, privacy, refund policy) and the footer's business info.

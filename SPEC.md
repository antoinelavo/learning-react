# Spec: Admin dashboard redesign (shell + overview)

## Goal
Give every admin page a modern, consistent shell (grouped sidebar, mobile drawer) and rebuild the `/admin` overview so the owner sees key numbers and what needs action at a glance. Light, neutral look that matches the rest of the site.

## Included
- **Shell** in `app/admin/layout.jsx`, wrapping every page under `app/admin/`:
  - Desktop: left sidebar below the site header, with 5 groups (Korean labels):
    - 개요: 개요 (`/admin`), 통계 (`/admin/statistics`)
    - 선생님: 선생님 검색 (`/admin/teachers`), 플러스 회원 (`/admin/tiers`)
    - 결제: 결제 요청 (`/admin/payments`), 플러스 결제 요청 (`/admin/plus-payments`, red badge with the pending bank-transfer count, as today), 자료 마켓 (`/admin/marketplace`)
    - 커뮤니티: 커뮤니티 초안 (`/admin/community/drafts`), 커뮤니티 신고 관리 (`/admin/community/reports`)
    - 채팅: 채팅 대화 (`/admin/conversations`), 채팅 알림 발송 (`/admin/chat-reminders`)
  - Active link is highlighted, including on nested routes (for example `/admin/conversations/[id]` highlights 채팅 대화).
  - Mobile: slim top bar under the site header with a menu button that opens a slide-in drawer with the same grouped links. The drawer closes on link click, on backdrop click and on Escape.
  - The site footer is not shown on `/admin` routes. The site header stays.
- **Overview** (`app/admin/page.jsx`), top to bottom:
  1. Stat cards: 선생님 (approved teachers), 학생 요청, 학원 요청, 뉴스레터 구독자 (student + hagwon lists combined). Same data sources as today's `DashboardCards`.
  2. "처리 필요" panel: pending teacher approvals (`teachers.status = 'pending'`) and pending 플러스 bank-transfer payments, each with its count and a link to its page. Shows an "all clear" state when both are 0.
  3. Teacher list (`TeacherList`, existing behavior).
  4. Todo list (`TodoList`, existing behavior).
- The old row of link buttons at the top of `/admin` is removed (the sidebar replaces it).
- The detailed student/hagwon stats table (`DashboardCards` rows: weekly new, open/closed, views, averages) stays available on the overview below the stat cards, restyled to match.

## Not included
- Restyling the content of other admin pages (they only gain the shell).
- Dark mode.
- New admin features, new routes, or changes to what any admin action does.
- Auth changes: pages keep their own client-side `role === 'admin'` check. The shell does not add protection. Real protection stays in RLS and `getAdminFromRequest`.
- Database, payment, or API route changes. No migrations.

## Rules
- Reuse `components/ui` (`Button`/`buttonClasses`, `Badge`, `Notice`, `cardClasses`, `Tabs`) and Tailwind. No new UI library.
- Light and neutral: white cards, thin gray borders, the site's existing colors and font, no gradients or heavy shadows.
- Site text in Korean. Code, comments and names in English.
- Visible loading and empty states for every card and panel. Counts that fail to load show "-", never a wrong number.
- Layout must work at 375px wide (no horizontal page scroll) and at desktop widths. Respect `prefers-reduced-motion` for the drawer animation.
- Sidebar links are real links (`next/link`), keyboard reachable, with visible focus.
- Touches no "Ask before changing" area. Reads (not writes) the `payments` table for the pending count, as the page does today.

## Done when
- [x] `app/admin/layout.jsx` renders the 5-group sidebar and the mobile top bar with drawer; every route under `app/admin/` uses it.
- [x] The active link is highlighted for the page and its nested routes.
- [x] The 플러스 결제 요청 link shows the pending-count badge when the count is above 0.
- [x] The site footer is hidden on `/admin` routes and still shown elsewhere.
- [x] `/admin` shows, in order: stat cards, the 처리 필요 panel, the teacher list, the todo list, plus the detailed stats table below the cards.
- [x] The 처리 필요 panel links to the teacher approval list and `/admin/plus-payments`, and shows an all-clear state at 0.
- [x] At 375px the drawer opens, closes (link, backdrop, Escape), and there is no horizontal page scroll (checked with a screenshot).
- [x] The old link-button row is gone from `app/admin/page.jsx`.
- [x] `npm run build` passes.

# Spec: Modern footer

## Goal
Replace the outdated footer with a modern multi-column layout that is easier to navigate and still shows the required business info.

## Included
- Rewrite `components/Footer.server.jsx` (used by `app/layout.js` and `pages/_app.js`).
- Two-column layout (no card, full-width with a top border): logo on the left, the three link groups on the right, with the business info below the links. No tagline.
- Three link columns:
  - **서비스:** 선생님 찾기 (`/find`), 학생 찾기 (`/students`), 학원 찾기 (`/hagwons`), SAT 학원 (`/sat-hagwons`), 커뮤니티 (`/community`)
  - **리소스:** IB 관련 정보 (`/blog`), IB 성적 계산기 (`/tools/ib-calculator`), 시험 일정 캘린더 (`/tools/calendar`) (`/tools` has no page, so the 도구 link was replaced)
  - **회사:** 소개 (`/aboutus`), 이용약관 (`/terms`), 개인정보처리방침 (`/privacy-policy`)
- Bottom bar with the year and name: `2026 IB Master`, with no © symbol.
- Delete the unused `components/Footer.js`.

## Not included
- No CTA button, social links, newsletter form or contact email.
- No changes to the header, terms or privacy pages, or the business info values.

## Rules
- Business info text is kept exactly as is: `IB Master | 사업자 등록 번호 634-10-03129 | 통신판매업신고: 신고면제 | 010 9785 3409 | 성남시 분당구 미금로 177 | 대표 박유진`. Only its layout and styling change (for example, one item per line or a wrapped list). This is the "Ask before changing" footer area, and the user approved layout-only changes.
- Remains a server component with no client JS.
- Desktop: brand column plus three link columns. Mobile: columns stack, or links go in a 2-column grid. No horizontal scroll.
- Keep dark-mode classes. Text must have enough contrast, so no `text-gray-300` on white.
- Replace the `p-[5em]` and `mt-[10em]` spacing with normal Tailwind spacing.
- Links are plain `Link` elements with hover and focus states. Site text is Korean.

## Done when
- [x] Footer shows the brand column and the three link columns with the exact links and order above, with 학생 찾기 second under 서비스.
- [x] Business info values are identical to the current ones.
- [x] Bottom bar has no © symbol.
- [x] Layout works at mobile and desktop widths in both light and dark mode (checked by running the site).
- [x] `components/Footer.js` is removed and nothing imports it.
- [x] `npm run build` passes.

# Spec: Modern landing page (CSS only)

## Goal
Make the landing page (`/`, `app/page.js`) look more modern with CSS-only styling and simple effects, without hurting performance or SEO.

## Included
- **Scroll reveal:** sections fade and slide in as they enter the viewport, using CSS scroll-driven animations (`animation-timeline: view()`) inside `@supports`. Unsupported browsers see the final state immediately.
- **Hover and press:** cards lift with a soft shadow, buttons and the bottom CTA tiles scale slightly, and FAQ `<details>` open smoothly.
- **Hero polish:** soft blurred brand-blue gradient background, and a subtle gradient on the key words of the problem quotes and headline.
- **Section styling:** a modern look for the comparison cards, the problem quotes, the SEO text cards and the bottom CTA tiles, with consistent rounded corners, borders, spacing and shadows.
- Keyframes and helper classes go in `styles/globals.css` or `tailwind.config.js`. Everything else is Tailwind classes in `app/page.js`.

## Not included
- No Korean text changes, no section reordering or removal.
- No new JS, components, client components, animation libraries or images.
- No changes to the header, footer or other pages.
- No changes to metadata, JSON-LD or the hero image (`next/image`, `priority`, `fetchPriority`).

## Rules
- Text stays in server-rendered HTML. Nothing is hidden with `display: none`. Reveal effects only change opacity and transform.
- The reveal must not cause layout shift, so animate transform and opacity only. The hero must not be animated in a way that delays LCP.
- Wrap all motion in `@media (prefers-reduced-motion: no-preference)`. Reduced-motion users get no animation.
- Keep existing UI kit usage (`buttonClasses`, `cardClasses`) where it fits.
- Brand blue stays the Tailwind `blue-500` (`#3D9BE9`).
- Layout works from 375px to desktop with no horizontal scroll. Contrast stays readable.
- No "Ask before changing" areas are touched.

## Done when
- [x] Hero, problem quotes, comparison cards, FAQ, SEO text cards and bottom CTA tiles have the new styling, with identical Korean text and order.
- [x] Scroll reveal is CSS-only, uses `animation-timeline: view()` under `@supports`, and is disabled under `prefers-reduced-motion: reduce`.
- [x] Hover, press and FAQ-open effects work (checked in a browser).
- [x] No new JS or client components on the page, and the LCP image markup is unchanged.
- [x] Verified by screenshots at 375px and 1280px that nothing is clipped, hidden or horizontally scrolling.
- [x] `npm run build` passes.

## Follow-up (approved in chat): restraint pass
Decorative effects were removed as too much. What remains:
- [x] Plain look: no gradient text, accent bars, stripes, text chips, ring highlights, glows or gradient banners. Hero keeps the original soft gradient.
- [x] Kept: CSS scroll reveal, subtle card hover lift, small button press, FAQ chevron and smooth open.
- [x] "더보기 →" links became real tinted buttons with no arrow glyph.
- [x] Hero: 선생님 찾기 is the large primary button, 학생 찾기 is a secondary one.
- [x] Bottom tiles became a flat full-width banner with the same two CTAs and text.
